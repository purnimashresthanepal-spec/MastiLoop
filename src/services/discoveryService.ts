import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BlockedUserRecord,
  FriendRequestItem,
  FriendshipRecord,
  Person,
  UserProfile,
} from '../types';
import { getFriendRequestId, getOrderedFriendshipId } from '../utils/discoveryLogic';
import {
  generateDefaultUsername,
  PROFILE_LIMITS,
  validateUsername,
  type FirestoreUserProfileDoc,
} from '../utils/profileSyncLogic';

export type RemotePublicUserDoc = Partial<FirestoreUserProfileDoc> & { uid: string };

export async function fetchDiscoverableUsers(): Promise<RemotePublicUserDoc[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('discoverableBy', '==', 'everyone'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => ({
      ...(docSnap.data() as Partial<FirestoreUserProfileDoc>),
      uid: docSnap.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export function subscribeToDiscoverableUsers(
  onUpdate: (users: RemotePublicUserDoc[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'users'),
    where('discoverableBy', '==', 'everyone'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((docSnap) => ({
          ...(docSnap.data() as Partial<FirestoreUserProfileDoc>),
          uid: docSnap.id,
        })),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function fetchUserDocByUid(uid: string): Promise<RemotePublicUserDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return {
      ...(snap.data() as Partial<FirestoreUserProfileDoc>),
      uid: snap.id,
    };
  } catch {
    return null;
  }
}

export async function fetchMissingFriendProfiles(
  friendUids: string[],
  alreadyLoadedUids: Set<string>,
): Promise<RemotePublicUserDoc[]> {
  const missing = Array.from(new Set(friendUids))
    .filter((uid) => !alreadyLoadedUids.has(uid))
    .slice(0, 50);
  if (missing.length === 0) return [];

  const results: RemotePublicUserDoc[] = [];
  for (const uid of missing) {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        results.push({
          ...(snap.data() as Partial<FirestoreUserProfileDoc>),
          uid: snap.id,
        });
      }
    } catch {
      // Non-friends with restricted discovery are skipped safely; embedded request data handles display.
    }
  }
  return results;
}

export function subscribeToFriendRequests(
  uid: string,
  onUpdate: (requests: FriendRequestItem[]) => void,
): () => void {
  let incomingDocs: FriendRequestItem[] = [];
  let outgoingDocs: FriendRequestItem[] = [];

  const emitMerged = () => {
    const byId = new Map<string, FriendRequestItem>();
    for (const item of [...incomingDocs, ...outgoingDocs]) {
      byId.set(item.id, item);
    }
    onUpdate(Array.from(byId.values()));
  };

  const incomingQuery = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    limit(100),
  );
  const outgoingQuery = query(
    collection(db, 'friendRequests'),
    where('fromUid', '==', uid),
    limit(100),
  );

  const logSnapshotError = (error: unknown, path: string) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      // Logged by handleFirestoreError without throwing uncaught async observer error
    }
  };

  const unsubIncoming = onSnapshot(
    incomingQuery,
    (snap) => {
      incomingDocs = snap.docs.map((d) => ({
        ...(d.data() as Omit<FriendRequestItem, 'id'>),
        id: d.id,
      }));
      emitMerged();
    },
    (error) => logSnapshotError(error, 'friendRequests'),
  );

  const unsubOutgoing = onSnapshot(
    outgoingQuery,
    (snap) => {
      outgoingDocs = snap.docs.map((d) => ({
        ...(d.data() as Omit<FriendRequestItem, 'id'>),
        id: d.id,
      }));
      emitMerged();
    },
    (error) => logSnapshotError(error, 'friendRequests'),
  );

  return () => {
    unsubIncoming();
    unsubOutgoing();
  };
}

export function subscribeToFriendships(
  uid: string,
  onUpdate: (friendships: FriendshipRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'friendships'),
    where('users', 'array-contains', uid),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<FriendshipRecord, 'id'>),
          id: d.id,
        })),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'friendships');
      } catch {
        // Logged by handleFirestoreError
      }
    },
  );
}

export function subscribeToBlocks(
  uid: string,
  onUpdate: (blocks: BlockedUserRecord[]) => void,
): () => void {
  const q = query(collection(db, 'users', uid, 'blocks'), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          blockedUid: d.id,
          blockedName: (d.data()?.blockedName as string) || 'Member',
        })),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/blocks`);
      } catch {
        // Logged by handleFirestoreError
      }
    },
  );
}

export async function sendFriendRequestToUser(
  selfUid: string,
  selfProfile: UserProfile,
  target: Pick<Person, 'id' | 'uid'>,
): Promise<void> {
  const toUid = target.uid || target.id;
  if (!toUid || toUid === selfUid) return;

  const requestId = getFriendRequestId(selfUid, toUid);
  const path = `friendRequests/${requestId}`;
  const rawHandle = selfProfile.username ? validateUsername(selfProfile.username) : null;
  const fromUsername =
    rawHandle && rawHandle.valid
      ? rawHandle.normalized
      : generateDefaultUsername(selfProfile.displayName, selfUid);

  const payload: Record<string, unknown> = {
    id: requestId,
    fromUid: selfUid,
    toUid,
    fromName: (selfProfile.displayName || 'Member').trim().slice(0, PROFILE_LIMITS.DISPLAY_NAME_MAX) || 'Member',
    fromUsername,
    fromAvatarColor: PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(selfProfile.avatarColor)
      ? selfProfile.avatarColor
      : '#6C4CF1',
    fromInitials:
      (selfProfile.avatarInitials || 'ML').trim().slice(0, PROFILE_LIMITS.AVATAR_INITIALS_MAX) || 'ML',
    fromRegion:
      (selfProfile.country || 'Worldwide').trim().slice(0, PROFILE_LIMITS.COUNTRY_MAX) || 'Worldwide',
    fromLanguage:
      (selfProfile.language || 'English').trim().slice(0, PROFILE_LIMITS.LANGUAGE_MAX) || 'English',
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (selfProfile.photoURL) {
    payload.fromPhotoURL = selfProfile.photoURL.slice(0, PROFILE_LIMITS.PHOTO_URL_MAX);
  }

  try {
    const reqRef = doc(db, 'friendRequests', requestId);
    try {
      const existingSnap = await getDoc(reqRef);
      if (existingSnap.exists()) {
        const existingStatus = existingSnap.data()?.status;
        if (existingStatus === 'pending') {
          return;
        }
        await deleteDoc(reqRef);
      }
    } catch {
      // Proceed to create if pre-check lookup was blocked
    }
    await setDoc(reqRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequestDoc(request: FriendRequestItem): Promise<void> {
  const uidA = request.fromUid < request.toUid ? request.fromUid : request.toUid;
  const uidB = request.fromUid < request.toUid ? request.toUid : request.fromUid;
  const friendshipId = `${uidA}_${uidB}`;
  const path = `friendRequests/${request.id} & friendships/${friendshipId}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friendRequests', request.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'friendships', friendshipId), {
      id: friendshipId,
      uidA,
      uidB,
      users: [uidA, uidB],
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectFriendRequestDoc(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelFriendRequestDoc(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeFriendshipDoc(
  selfUid: string,
  targetUid: string,
  knownRequestIds: string[] = [],
): Promise<void> {
  const friendshipId = getOrderedFriendshipId(selfUid, targetUid);
  const path = `friendships/${friendshipId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'friendships', friendshipId));
    for (const reqId of knownRequestIds) {
      batch.delete(doc(db, 'friendRequests', reqId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function blockUserDoc(
  selfUid: string,
  targetUid: string,
  targetName: string,
): Promise<void> {
  const path = `users/${selfUid}/blocks/${targetUid}`;
  try {
    await setDoc(doc(db, 'users', selfUid, 'blocks', targetUid), {
      blockedUid: targetUid,
      blockedName: targetName.trim().slice(0, 40) || 'Member',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUserDoc(selfUid: string, targetUid: string): Promise<void> {
  const path = `users/${selfUid}/blocks/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', selfUid, 'blocks', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

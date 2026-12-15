import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type { AuthAccountInfo, UserProfile } from '../types';
import {
  buildPrivateAccountPayload,
  sanitizeUserProfileForFirestore,
  type FirestoreUserProfileDoc,
} from '../utils/profileSyncLogic';

export function toAuthAccountInfo(user: User): AuthAccountInfo {
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    displayName: user.displayName,
    photoURL: user.photoURL,
    providerId: user.providerData[0]?.providerId || 'google.com',
  };
}

export async function signInWithGoogle(): Promise<AuthAccountInfo> {
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    return toAuthAccountInfo(credential.user);
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in was cancelled before finishing.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('This app domain is not yet authorized in Firebase Authentication.');
    }
    throw new Error(
      error instanceof Error ? error.message : 'Unable to sign in with Google right now.',
    );
  }
}

export async function signOutFromFirebase(uid?: string): Promise<void> {
  if (uid) {
    try {
      await updatePresenceStatus(uid, false);
    } catch {
      // Ignore presence cleanup failures on sign-out
    }
  }
  await signOut(auth);
}

export async function fetchUserProfile(
  uid: string,
): Promise<Partial<FirestoreUserProfileDoc> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as Partial<FirestoreUserProfileDoc>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserAccountAndProfile(
  authUser: AuthAccountInfo,
  profile: UserProfile,
  existsInFirestore: boolean,
): Promise<void> {
  const userPath = `users/${authUser.uid}`;
  const privatePath = `users/${authUser.uid}/private/info`;
  const cleanPublic = sanitizeUserProfileForFirestore(profile, authUser);
  const cleanPrivate = buildPrivateAccountPayload(authUser);

  if (!existsInFirestore) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', authUser.uid), {
        ...cleanPublic,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', authUser.uid, 'private', 'info'), {
        ...cleanPrivate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${userPath} & ${privatePath}`);
    }
  }

  try {
    const updatePayload: Record<string, unknown> = {
      displayName: cleanPublic.displayName,
      bio: cleanPublic.bio,
      country: cleanPublic.country,
      language: cleanPublic.language,
      interests: cleanPublic.interests,
      avatarColor: cleanPublic.avatarColor,
      avatarInitials: cleanPublic.avatarInitials,
      discoverableBy: cleanPublic.discoverableBy,
      messageRequests: cleanPublic.messageRequests,
      callsAllowedFrom: cleanPublic.callsAllowedFrom,
      showActivityStatus: cleanPublic.showActivityStatus,
      isOnline: true,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPublic.photoURL) {
      updatePayload.photoURL = cleanPublic.photoURL;
    }
    await updateDoc(doc(db, 'users', authUser.uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function syncProgressToFirestore(
  uid: string,
  profile: UserProfile,
): Promise<void> {
  const userPath = `users/${uid}`;
  const cleanPublic = sanitizeUserProfileForFirestore(profile, {
    uid,
    displayName: profile.displayName,
    photoURL: profile.photoURL ?? null,
  });

  try {
    const updatePayload: Record<string, unknown> = {
      badges: cleanPublic.badges,
      gamesPlayed: cleanPublic.gamesPlayed,
      dailyChallengeCompleted: cleanPublic.dailyChallengeCompleted,
      streakCurrent: cleanPublic.streakCurrent,
      streakBest: cleanPublic.streakBest,
      isOnline: true,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPublic.streakLastActiveDate) {
      updatePayload.streakLastActiveDate = cleanPublic.streakLastActiveDate;
    }
    await updateDoc(doc(db, 'users', uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function updatePresenceStatus(uid: string, isOnline: boolean): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function deleteUserAccountData(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

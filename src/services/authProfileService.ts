import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  deleteField,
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
import { formatFirebaseAuthError } from '../utils/authFormLogic';
import {
  buildPrivateAccountPayload,
  generateDefaultUsername,
  needsStage2Migration,
  PROFILE_LIMITS,
  sanitizeUserProfileForFirestore,
  validateUsername,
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
    throw new Error(formatFirebaseAuthError(error, 'Unable to sign in with Google right now.'));
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<AuthAccountInfo> {
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    try {
      await reload(credential.user);
    } catch {
      // Ignore reload failure right after sign-in and use credential user
    }
    return toAuthAccountInfo(auth.currentUser ?? credential.user);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'Unable to log in with email and password.'));
  }
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
): Promise<{ account: AuthAccountInfo; verificationSent: boolean }> {
  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const trimmedName = displayName.trim();
    if (trimmedName) {
      try {
        await updateProfile(credential.user, { displayName: trimmedName });
      } catch {
        // Ignore profile name update issues right after account creation
      }
    }

    let verificationSent = false;
    try {
      await sendEmailVerification(credential.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }

    return {
      account: {
        ...toAuthAccountInfo(credential.user),
        displayName: trimmedName || credential.user.displayName,
      },
      verificationSent,
    };
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'Unable to create your account right now.'));
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'Unable to send password reset email right now.'));
  }
}

export async function resendCurrentUserVerification(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Your session ended. Please log in again.');
  }
  try {
    await sendEmailVerification(user);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'Unable to resend verification email right now.'));
  }
}

export async function refreshCurrentAuthUser(): Promise<AuthAccountInfo | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    await reload(user);
    return toAuthAccountInfo(auth.currentUser ?? user);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'Unable to check verification status right now.'));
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

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string,
): Promise<{ available: boolean; normalized: string; error?: string }> {
  const check = validateUsername(rawUsername);
  if (!check.valid) {
    return { available: false, normalized: check.normalized, error: check.error };
  }
  const path = `usernames/${check.normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', check.normalized));
    if (!snap.exists()) {
      return { available: true, normalized: check.normalized };
    }
    const ownerUid = snap.data()?.uid;
    if (currentUid && ownerUid === currentUid) {
      return { available: true, normalized: check.normalized };
    }
    return {
      available: false,
      normalized: check.normalized,
      error: `@${check.normalized} is already taken.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function resolveUniqueAvailableUsername(
  desired: string,
  uid: string,
): Promise<string> {
  const baseCheck = validateUsername(desired);
  const candidateBase = baseCheck.valid
    ? baseCheck.normalized
    : generateDefaultUsername(desired, uid);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate =
      attempt === 0
        ? candidateBase
        : `${candidateBase.slice(0, PROFILE_LIMITS.USERNAME_MAX - 3)}_${Math.floor(10 + Math.random() * 89)}`;
    const snap = await getDoc(doc(db, 'usernames', candidate));
    if (!snap.exists() || snap.data()?.uid === uid) {
      return candidate;
    }
  }
  return generateDefaultUsername('member', `${uid}${Date.now().toString(36).slice(-3)}`);
}

export async function migrateStage1UserProfile(
  authUser: AuthAccountInfo,
  remoteDoc: Partial<FirestoreUserProfileDoc>,
  preferredUsername?: string,
): Promise<{ username: string; friendsCount: number; postsCount: number }> {
  const userPath = `users/${authUser.uid}`;
  const existingValidHandle =
    typeof remoteDoc.username === 'string' && validateUsername(remoteDoc.username).valid
      ? remoteDoc.username
      : null;

  const seedHandle =
    existingValidHandle ??
    (preferredUsername && validateUsername(preferredUsername).valid
      ? validateUsername(preferredUsername).normalized
      : generateDefaultUsername(remoteDoc.displayName || authUser.displayName, authUser.uid));

  try {
    const uniqueHandle = existingValidHandle
      ? existingValidHandle
      : await resolveUniqueAvailableUsername(seedHandle, authUser.uid);

    const batch = writeBatch(db);
    const usernameSnap = await getDoc(doc(db, 'usernames', uniqueHandle));
    if (!usernameSnap.exists()) {
      batch.set(doc(db, 'usernames', uniqueHandle), {
        uid: authUser.uid,
        createdAt: serverTimestamp(),
      });
    }

    const migrationUpdate: Record<string, unknown> = {
      isOnline: true,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (!existingValidHandle) {
      migrationUpdate.username = uniqueHandle;
    }
    const friendsCount =
      typeof remoteDoc.friendsCount === 'number' ? remoteDoc.friendsCount : 0;
    if (typeof remoteDoc.friendsCount !== 'number') {
      migrationUpdate.friendsCount = 0;
    }
    const postsCount =
      typeof remoteDoc.postsCount === 'number' ? remoteDoc.postsCount : 0;
    if (typeof remoteDoc.postsCount !== 'number') {
      migrationUpdate.postsCount = 0;
    }

    batch.update(doc(db, 'users', authUser.uid), migrationUpdate);
    await batch.commit();
    return { username: uniqueHandle, friendsCount, postsCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveUserAccountAndProfile(
  authUser: AuthAccountInfo,
  profile: UserProfile,
  _existsInFirestore: boolean,
  previousUsername?: string,
): Promise<string> {
  const userPath = `users/${authUser.uid}`;
  const privatePath = `users/${authUser.uid}/private/info`;
  const cleanPublic = sanitizeUserProfileForFirestore(profile, authUser);
  const cleanPrivate = buildPrivateAccountPayload(authUser);

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(doc(db, 'users', authUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!existingUserSnap.exists()) {
    try {
      const resolvedUsername = await resolveUniqueAvailableUsername(
        cleanPublic.username,
        authUser.uid,
      );
      const batch = writeBatch(db);
      const existingHandleSnap = await getDoc(doc(db, 'usernames', resolvedUsername));
      if (!existingHandleSnap.exists()) {
        batch.set(doc(db, 'usernames', resolvedUsername), {
          uid: authUser.uid,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'users', authUser.uid), {
        ...cleanPublic,
        username: resolvedUsername,
        friendsCount: 0,
        postsCount: 0,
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
      return resolvedUsername;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${userPath} & ${privatePath}`);
    }
  }

  try {
    const existingData = existingUserSnap.data() as Partial<FirestoreUserProfileDoc>;
    let currentHandle =
      typeof existingData.username === 'string' && validateUsername(existingData.username).valid
        ? existingData.username
        : previousUsername;

    if (needsStage2Migration(existingData)) {
      const migrated = await migrateStage1UserProfile(
        authUser,
        existingData,
        cleanPublic.username,
      );
      currentHandle = migrated.username;
    }

    const updatePayload: Record<string, unknown> = {
      username: cleanPublic.username,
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
    if (profile.photoURL === '') {
      updatePayload.photoURL = deleteField();
    } else if (cleanPublic.photoURL) {
      updatePayload.photoURL = cleanPublic.photoURL;
    }

    if (profile.coverPhotoURL === '') {
      updatePayload.coverPhotoURL = deleteField();
      updatePayload.coverPositionY = deleteField();
    } else {
      if (cleanPublic.coverPhotoURL) {
        updatePayload.coverPhotoURL = cleanPublic.coverPhotoURL;
      }
      if (typeof cleanPublic.coverPositionY === 'number') {
        updatePayload.coverPositionY = cleanPublic.coverPositionY;
      }
    }

    const syncAuthPhoto = async () => {
      if (!auth.currentUser) return;
      try {
        if (profile.photoURL === '') {
          await updateProfile(auth.currentUser, { photoURL: '' });
        } else if (cleanPublic.photoURL && cleanPublic.photoURL !== auth.currentUser.photoURL) {
          await updateProfile(auth.currentUser, { photoURL: cleanPublic.photoURL });
        }
      } catch {
        // Non-blocking: Firestore profile already holds the authoritative photoURL
      }
    };

    const nextSnap = await getDoc(doc(db, 'usernames', cleanPublic.username));
    const needsHandleReservation =
      !nextSnap.exists() ||
      (currentHandle !== undefined && currentHandle !== cleanPublic.username);

    if (needsHandleReservation) {
      if (nextSnap.exists() && nextSnap.data()?.uid !== authUser.uid) {
        throw new Error(`@${cleanPublic.username} is already taken.`);
      }

      const batch = writeBatch(db);
      if (!nextSnap.exists()) {
        batch.set(doc(db, 'usernames', cleanPublic.username), {
          uid: authUser.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (currentHandle && currentHandle !== cleanPublic.username) {
        const oldSnap = await getDoc(doc(db, 'usernames', currentHandle));
        if (oldSnap.exists() && oldSnap.data()?.uid === authUser.uid) {
          batch.delete(doc(db, 'usernames', currentHandle));
        }
      }
      batch.update(doc(db, 'users', authUser.uid), updatePayload);
      await batch.commit();
      await syncAuthPhoto();
      return cleanPublic.username;
    }

    await updateDoc(doc(db, 'users', authUser.uid), updatePayload);
    await syncAuthPhoto();
    return cleanPublic.username;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) {
      throw error;
    }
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

export async function syncFriendsCountToFirestore(
  uid: string,
  friendsCount: number,
): Promise<void> {
  const userPath = `users/${uid}`;
  const safeCount = Math.max(0, Math.min(100_000, Math.floor(friendsCount)));
  try {
    await updateDoc(doc(db, 'users', uid), {
      friendsCount: safeCount,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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

export async function deleteUserAccountData(uid: string, username?: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid));
    if (username && validateUsername(username).valid) {
      const handleSnap = await getDoc(doc(db, 'usernames', username));
      if (handleSnap.exists() && handleSnap.data()?.uid === uid) {
        batch.delete(doc(db, 'usernames', username));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

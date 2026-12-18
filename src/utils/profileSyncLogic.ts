import type { AuthAccountInfo, UserProfile } from '../types';
import { getInitials } from './appLogic';

// Verbatim boundary constants synchronized with firebase-blueprint.json & firestore.rules
export const PROFILE_LIMITS = {
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  UID_MAX: 128,
  USERNAME_PATTERN: /^[a-z0-9_]+$/,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 28,
  BIO_MAX: 240,
  COUNTRY_MAX: 64,
  LANGUAGE_MAX: 48,
  INTERESTS_MAX: 5,
  INTEREST_ITEM_MAX: 32,
  AVATAR_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  AVATAR_INITIALS_MAX: 4,
  PHOTO_URL_MAX: 512,
  COVER_PHOTO_URL_MAX: 512,
  COVER_POS_MIN: 0,
  COVER_POS_MAX: 100,
  BADGES_MAX: 24,
  BADGE_ITEM_MAX: 48,
  STREAK_DATE_MAX: 16,
  EMAIL_MAX: 254,
  PROVIDER_ID_MAX: 64,
} as const;

export interface FirestoreUserProfileDoc {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  country: string;
  language: string;
  interests: string[];
  avatarColor: string;
  avatarInitials: string;
  photoURL?: string;
  coverPhotoURL?: string;
  coverPositionY?: number;
  ageConfirmed: boolean;
  discoverableBy: 'everyone' | 'friends' | 'nobody';
  messageRequests: 'requests' | 'friends';
  callsAllowedFrom: 'everyone' | 'friends' | 'nobody';
  showActivityStatus: boolean;
  isOnline: boolean;
  friendsCount: number;
  postsCount: number;
  badges: string[];
  gamesPlayed: number;
  dailyChallengeCompleted: boolean;
  streakCurrent: number;
  streakBest: number;
  streakLastActiveDate?: string;
  createdAt?: unknown;
  lastActiveAt?: unknown;
  updatedAt?: unknown;
}

export interface FirestorePrivateAccountDoc {
  uid: string;
  email: string;
  emailVerified: boolean;
  providerId: string;
  ageConfirmed: boolean;
}

function clampString(value: string | undefined | null, maxLength: number, fallback = ''): string {
  const cleaned = (value ?? '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

function clampInt(value: number | undefined | null, max = 1_000_000): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.floor(value)));
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, PROFILE_LIMITS.USERNAME_MAX);
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (cleaned.length < PROFILE_LIMITS.USERNAME_MIN) {
    return {
      valid: false,
      normalized: cleaned,
      error: `Username must be at least ${PROFILE_LIMITS.USERNAME_MIN} characters.`,
    };
  }
  if (cleaned.length > PROFILE_LIMITS.USERNAME_MAX) {
    return {
      valid: false,
      normalized: cleaned.slice(0, PROFILE_LIMITS.USERNAME_MAX),
      error: `Username must be ${PROFILE_LIMITS.USERNAME_MAX} characters or fewer.`,
    };
  }
  if (!PROFILE_LIMITS.USERNAME_PATTERN.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Use lowercase letters, numbers, and underscores only.',
    };
  }
  return { valid: true, normalized: cleaned };
}

export function generateDefaultUsername(displayName: string | null | undefined, uid: string): string {
  const base = normalizeUsername(displayName || 'member') || 'member';
  const suffix = uid
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 4) || '1000';
  const maxBase = PROFILE_LIMITS.USERNAME_MAX - suffix.length - 1;
  const trimmedBase = base.slice(0, Math.max(2, maxBase));
  return `${trimmedBase}_${suffix}`.slice(0, PROFILE_LIMITS.USERNAME_MAX);
}

export function formatJoinDate(timestampValue: unknown): string {
  if (!timestampValue) return 'Joined recently';
  try {
    let date: Date | null = null;
    if (timestampValue instanceof Date) {
      date = timestampValue;
    } else if (
      typeof timestampValue === 'object' &&
      timestampValue !== null &&
      'toDate' in timestampValue &&
      typeof (timestampValue as { toDate: () => Date }).toDate === 'function'
    ) {
      date = (timestampValue as { toDate: () => Date }).toDate();
    } else if (
      typeof timestampValue === 'object' &&
      timestampValue !== null &&
      'seconds' in timestampValue &&
      typeof (timestampValue as { seconds: number }).seconds === 'number'
    ) {
      date = new Date((timestampValue as { seconds: number }).seconds * 1000);
    } else if (typeof timestampValue === 'string' || typeof timestampValue === 'number') {
      date = new Date(timestampValue);
    }
    if (!date || Number.isNaN(date.getTime())) return 'Joined recently';
    return `Joined ${date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
  } catch {
    return 'Joined recently';
  }
}

export function needsStage2Migration(remoteDoc: Partial<FirestoreUserProfileDoc> | null): boolean {
  if (!remoteDoc) return false;
  return (
    typeof remoteDoc.username !== 'string' ||
    !validateUsername(remoteDoc.username).valid ||
    typeof remoteDoc.friendsCount !== 'number' ||
    typeof remoteDoc.postsCount !== 'number'
  );
}

export function formatFirebaseErrorMessage(error: unknown, fallback: string): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  let detail = raw;
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        detail = parsed.error.trim();
      }
    } catch {
      // Keep raw string when not valid JSON
    }
  }

  const lower = detail.toLowerCase();
  if (lower.includes('already taken')) {
    return detail;
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Firebase shared free quota was reached. Saved locally — please try again shortly.';
  }
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Firebase security rules blocked this sync. Please refresh the page or sign out and back in.';
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('offline') ||
    lower.includes('network-request-failed')
  ) {
    return 'Could not reach Firebase right now. Saved locally — check your connection and retry.';
  }
  if (detail && !detail.startsWith('{')) {
    return detail.length <= 180 ? detail : `${detail.slice(0, 177)}...`;
  }
  return fallback;
}

export function sanitizeUserProfileForFirestore(
  profile: UserProfile,
  authUser: Pick<AuthAccountInfo, 'uid' | 'displayName' | 'photoURL'>,
): FirestoreUserProfileDoc {
  const rawName = clampString(
    profile.displayName || authUser.displayName,
    PROFILE_LIMITS.DISPLAY_NAME_MAX,
    'Member',
  );
  const displayName =
    rawName.length >= PROFILE_LIMITS.DISPLAY_NAME_MIN
      ? rawName
      : `${rawName} `.trim().padEnd(PROFILE_LIMITS.DISPLAY_NAME_MIN, '_');

  const rawHandle = profile.username ? validateUsername(profile.username) : null;
  const username =
    rawHandle && rawHandle.valid
      ? rawHandle.normalized
      : generateDefaultUsername(displayName, authUser.uid || 'user');

  const avatarColor = PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(profile.avatarColor)
    ? profile.avatarColor
    : '#6C4CF1';

  const avatarInitials = clampString(
    profile.avatarInitials || getInitials(displayName),
    PROFILE_LIMITS.AVATAR_INITIALS_MAX,
    'ML',
  );

  const interests = (profile.interests || [])
    .map((item) => clampString(item, PROFILE_LIMITS.INTEREST_ITEM_MAX))
    .filter(Boolean)
    .slice(0, PROFILE_LIMITS.INTERESTS_MAX);

  const safeInterests = interests.length > 0 ? interests : ['Games'];

  const badges = (profile.badges || [])
    .map((item) => clampString(item, PROFILE_LIMITS.BADGE_ITEM_MAX))
    .filter(Boolean)
    .slice(0, PROFILE_LIMITS.BADGES_MAX);

  const payload: FirestoreUserProfileDoc = {
    uid: clampString(authUser.uid, PROFILE_LIMITS.UID_MAX),
    username,
    displayName,
    bio: clampString(profile.bio, PROFILE_LIMITS.BIO_MAX, ''),
    country: clampString(profile.country, PROFILE_LIMITS.COUNTRY_MAX, 'Worldwide'),
    language: clampString(profile.language, PROFILE_LIMITS.LANGUAGE_MAX, 'English'),
    interests: safeInterests,
    avatarColor,
    avatarInitials,
    ageConfirmed: true,
    discoverableBy: profile.privacy?.discoverableBy ?? 'everyone',
    messageRequests: profile.privacy?.messageRequests ?? 'requests',
    callsAllowedFrom: profile.privacy?.callsAllowedFrom ?? 'friends',
    showActivityStatus: profile.privacy?.showActivityStatus ?? true,
    isOnline: profile.isOnline ?? true,
    friendsCount: clampInt(profile.friendsCount, 100_000),
    postsCount: clampInt(profile.postsCount, 1_000_000),
    badges,
    gamesPlayed: clampInt(profile.gamesPlayed, 1_000_000),
    dailyChallengeCompleted: Boolean(profile.dailyChallengeCompleted),
    streakCurrent: clampInt(profile.streak?.current, 10_000),
    streakBest: clampInt(profile.streak?.best, 10_000),
  };

  const photo =
    profile.photoURL === ''
      ? ''
      : clampString(
          profile.photoURL !== undefined ? profile.photoURL : authUser.photoURL,
          PROFILE_LIMITS.PHOTO_URL_MAX,
        );
  if (photo) {
    payload.photoURL = photo;
  }

  const coverPhoto =
    profile.coverPhotoURL === ''
      ? ''
      : clampString(profile.coverPhotoURL, PROFILE_LIMITS.COVER_PHOTO_URL_MAX);
  if (coverPhoto) {
    payload.coverPhotoURL = coverPhoto;
    payload.coverPositionY =
      typeof profile.coverPositionY === 'number' && Number.isFinite(profile.coverPositionY)
        ? Math.max(
            PROFILE_LIMITS.COVER_POS_MIN,
            Math.min(PROFILE_LIMITS.COVER_POS_MAX, Math.round(profile.coverPositionY)),
          )
        : 50;
  } else if (
    typeof profile.coverPositionY === 'number' &&
    Number.isFinite(profile.coverPositionY)
  ) {
    payload.coverPositionY = Math.max(
      PROFILE_LIMITS.COVER_POS_MIN,
      Math.min(PROFILE_LIMITS.COVER_POS_MAX, Math.round(profile.coverPositionY)),
    );
  }

  const lastStreakDate = clampString(
    profile.streak?.lastActiveDate,
    PROFILE_LIMITS.STREAK_DATE_MAX,
  );
  if (lastStreakDate) {
    payload.streakLastActiveDate = lastStreakDate;
  }

  return payload;
}

export function buildPrivateAccountPayload(
  authUser: Pick<AuthAccountInfo, 'uid' | 'email' | 'emailVerified' | 'providerId'>,
): FirestorePrivateAccountDoc {
  return {
    uid: clampString(authUser.uid, PROFILE_LIMITS.UID_MAX),
    email: clampString(authUser.email, PROFILE_LIMITS.EMAIL_MAX, ''),
    emailVerified: Boolean(authUser.emailVerified),
    providerId: clampString(authUser.providerId, PROFILE_LIMITS.PROVIDER_ID_MAX, 'google.com'),
    ageConfirmed: true,
  };
}

export function mergeAuthAndFirestoreProfile(
  baseProfile: UserProfile,
  authUser: Pick<AuthAccountInfo, 'uid' | 'displayName' | 'photoURL'>,
  remoteData: Partial<FirestoreUserProfileDoc> | null,
): UserProfile {
  if (remoteData && typeof remoteData.displayName === 'string') {
    const resolvedUsername =
      typeof remoteData.username === 'string' && validateUsername(remoteData.username).valid
        ? remoteData.username
        : generateDefaultUsername(remoteData.displayName, authUser.uid);

    return {
      ...baseProfile,
      uid: authUser.uid,
      username: resolvedUsername,
      displayName: remoteData.displayName,
      bio: typeof remoteData.bio === 'string' ? remoteData.bio : baseProfile.bio,
      country: typeof remoteData.country === 'string' ? remoteData.country : baseProfile.country,
      language: typeof remoteData.language === 'string' ? remoteData.language : baseProfile.language,
      interests:
        Array.isArray(remoteData.interests) && remoteData.interests.length > 0
          ? remoteData.interests.slice(0, PROFILE_LIMITS.INTERESTS_MAX)
          : baseProfile.interests,
      avatarColor:
        typeof remoteData.avatarColor === 'string' &&
        PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(remoteData.avatarColor)
          ? remoteData.avatarColor
          : baseProfile.avatarColor,
      avatarInitials:
        typeof remoteData.avatarInitials === 'string'
          ? remoteData.avatarInitials
          : getInitials(remoteData.displayName),
      photoURL:
        remoteData.photoURL ||
        (baseProfile.photoURL === '' ? undefined : authUser.photoURL || baseProfile.photoURL),
      coverPhotoURL:
        typeof remoteData.coverPhotoURL === 'string' && remoteData.coverPhotoURL
          ? remoteData.coverPhotoURL
          : undefined,
      coverPositionY:
        typeof remoteData.coverPositionY === 'number' ? remoteData.coverPositionY : 50,
      ageConfirmed: remoteData.ageConfirmed ?? true,
      isOnline: remoteData.isOnline ?? true,
      lastActiveAt: 'Just now',
      joinDate: formatJoinDate(remoteData.createdAt),
      friendsCount:
        typeof remoteData.friendsCount === 'number'
          ? remoteData.friendsCount
          : baseProfile.friendsCount ?? 0,
      postsCount:
        typeof remoteData.postsCount === 'number'
          ? remoteData.postsCount
          : baseProfile.postsCount ?? 0,
      privacy: {
        discoverableBy: remoteData.discoverableBy ?? baseProfile.privacy.discoverableBy,
        messageRequests: remoteData.messageRequests ?? baseProfile.privacy.messageRequests,
        callsAllowedFrom: remoteData.callsAllowedFrom ?? baseProfile.privacy.callsAllowedFrom,
        showActivityStatus:
          remoteData.showActivityStatus ?? baseProfile.privacy.showActivityStatus,
      },
      badges: Array.isArray(remoteData.badges) ? remoteData.badges : baseProfile.badges,
      gamesPlayed:
        typeof remoteData.gamesPlayed === 'number'
          ? remoteData.gamesPlayed
          : baseProfile.gamesPlayed,
      dailyChallengeCompleted:
        typeof remoteData.dailyChallengeCompleted === 'boolean'
          ? remoteData.dailyChallengeCompleted
          : baseProfile.dailyChallengeCompleted,
      streak: {
        current:
          typeof remoteData.streakCurrent === 'number'
            ? remoteData.streakCurrent
            : baseProfile.streak.current,
        best:
          typeof remoteData.streakBest === 'number'
            ? remoteData.streakBest
            : baseProfile.streak.best,
        lastActiveDate:
          typeof remoteData.streakLastActiveDate === 'string'
            ? remoteData.streakLastActiveDate
            : baseProfile.streak.lastActiveDate,
      },
    };
  }

  const nextName =
    baseProfile.displayName === 'Alex' && authUser.displayName
      ? clampString(authUser.displayName, PROFILE_LIMITS.DISPLAY_NAME_MAX, 'Alex')
      : baseProfile.displayName;

  const fallbackUsername =
    baseProfile.username && baseProfile.username !== 'alex_orbit'
      ? normalizeUsername(baseProfile.username)
      : generateDefaultUsername(nextName, authUser.uid);

  return {
    ...baseProfile,
    uid: authUser.uid,
    username: fallbackUsername,
    displayName: nextName,
    avatarInitials: getInitials(nextName),
    photoURL: authUser.photoURL || baseProfile.photoURL,
    isOnline: true,
    lastActiveAt: 'Just now',
    joinDate: baseProfile.joinDate || 'Joined recently',
    friendsCount: baseProfile.friendsCount ?? 0,
    postsCount: baseProfile.postsCount ?? 0,
  };
}

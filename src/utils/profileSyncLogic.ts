import type { AuthAccountInfo, UserProfile } from '../types';
import { getInitials } from './appLogic';

// Verbatim boundary constants synchronized with firebase-blueprint.json & firestore.rules
export const PROFILE_LIMITS = {
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  UID_MAX: 128,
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
  BADGES_MAX: 24,
  BADGE_ITEM_MAX: 48,
  STREAK_DATE_MAX: 16,
  EMAIL_MAX: 254,
  PROVIDER_ID_MAX: 64,
} as const;

export interface FirestoreUserProfileDoc {
  uid: string;
  displayName: string;
  bio: string;
  country: string;
  language: string;
  interests: string[];
  avatarColor: string;
  avatarInitials: string;
  photoURL?: string;
  ageConfirmed: boolean;
  discoverableBy: 'everyone' | 'friends' | 'nobody';
  messageRequests: 'requests' | 'friends';
  callsAllowedFrom: 'everyone' | 'friends' | 'nobody';
  showActivityStatus: boolean;
  isOnline: boolean;
  badges: string[];
  gamesPlayed: number;
  dailyChallengeCompleted: boolean;
  streakCurrent: number;
  streakBest: number;
  streakLastActiveDate?: string;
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
    badges,
    gamesPlayed: clampInt(profile.gamesPlayed, 1_000_000),
    dailyChallengeCompleted: Boolean(profile.dailyChallengeCompleted),
    streakCurrent: clampInt(profile.streak?.current, 10_000),
    streakBest: clampInt(profile.streak?.best, 10_000),
  };

  const photo = clampString(profile.photoURL || authUser.photoURL, PROFILE_LIMITS.PHOTO_URL_MAX);
  if (photo) {
    payload.photoURL = photo;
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
    return {
      ...baseProfile,
      uid: authUser.uid,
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
      photoURL: remoteData.photoURL || authUser.photoURL || baseProfile.photoURL,
      ageConfirmed: remoteData.ageConfirmed ?? true,
      isOnline: remoteData.isOnline ?? true,
      lastActiveAt: 'Just now',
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

  return {
    ...baseProfile,
    uid: authUser.uid,
    displayName: nextName,
    avatarInitials: getInitials(nextName),
    photoURL: authUser.photoURL || baseProfile.photoURL,
    isOnline: true,
    lastActiveAt: 'Just now',
  };
}

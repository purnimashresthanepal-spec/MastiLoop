import type { PostVisibility, UserProfile } from '../types';

export type AppTextSize = 'compact' | 'normal' | 'large';

export interface UserAppSettings {
  defaultPostVisibility: PostVisibility;
  reelsAutoplay: boolean;
  reelsStartMuted: boolean;
  doubleTapToLike: boolean;
  dataSaver: boolean;
  reducedMotion: boolean;
  textSize: AppTextSize;
  showReadReceipts: boolean;
}

export const USER_SETTINGS_STORAGE_KEY = 'mastiloop_user_settings_v1';

export const DEFAULT_USER_APP_SETTINGS: UserAppSettings = {
  defaultPostVisibility: 'public',
  reelsAutoplay: true,
  reelsStartMuted: true,
  doubleTapToLike: true,
  dataSaver: false,
  reducedMotion: false,
  textSize: 'normal',
  showReadReceipts: true,
};

type SettingsListener = (settings: UserAppSettings) => void;
const listeners = new Set<SettingsListener>();

export function sanitizeUserAppSettings(raw: unknown): UserAppSettings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const defaultPostVisibility: PostVisibility =
    source.defaultPostVisibility === 'friends' ? 'friends' : 'public';
  const textSize: AppTextSize =
    source.textSize === 'compact' || source.textSize === 'large' ? source.textSize : 'normal';

  return {
    defaultPostVisibility,
    reelsAutoplay:
      typeof source.reelsAutoplay === 'boolean'
        ? source.reelsAutoplay
        : DEFAULT_USER_APP_SETTINGS.reelsAutoplay,
    reelsStartMuted:
      typeof source.reelsStartMuted === 'boolean'
        ? source.reelsStartMuted
        : DEFAULT_USER_APP_SETTINGS.reelsStartMuted,
    doubleTapToLike:
      typeof source.doubleTapToLike === 'boolean'
        ? source.doubleTapToLike
        : DEFAULT_USER_APP_SETTINGS.doubleTapToLike,
    dataSaver:
      typeof source.dataSaver === 'boolean'
        ? source.dataSaver
        : DEFAULT_USER_APP_SETTINGS.dataSaver,
    reducedMotion:
      typeof source.reducedMotion === 'boolean'
        ? source.reducedMotion
        : DEFAULT_USER_APP_SETTINGS.reducedMotion,
    textSize,
    showReadReceipts:
      typeof source.showReadReceipts === 'boolean'
        ? source.showReadReceipts
        : DEFAULT_USER_APP_SETTINGS.showReadReceipts,
  };
}

export function loadUserAppSettings(): UserAppSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_USER_APP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_APP_SETTINGS };
    return sanitizeUserAppSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_USER_APP_SETTINGS };
  }
}

export function saveUserAppSettings(next: UserAppSettings): UserAppSettings {
  const sanitized = sanitizeUserAppSettings(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn(sanitized));
  return sanitized;
}

export function updateUserAppSettings(patch: Partial<UserAppSettings>): UserAppSettings {
  return saveUserAppSettings({
    ...loadUserAppSettings(),
    ...patch,
  });
}

export function subscribeUserAppSettings(listener: SettingsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRootFontSizePercent(textSize: AppTextSize): string {
  if (textSize === 'compact') return '93.75%';
  if (textSize === 'large') return '109%';
  return '100%';
}

export function applyAccessibilitySettingsToDocument(settings: UserAppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('reduce-motion', settings.reducedMotion);
  root.style.fontSize = getRootFontSizePercent(settings.textSize);
}

export function buildAccountDataExport(params: {
  profile: UserProfile;
  settings: UserAppSettings;
  savedPostIds: string[];
  blockedCount: number;
  reportsCount: number;
}): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'MastiLoop',
      profile: {
        displayName: params.profile.displayName,
        username: params.profile.username,
        bio: params.profile.bio,
        country: params.profile.country,
        language: params.profile.language,
        interests: params.profile.interests,
        badges: params.profile.badges,
        friendsCount: params.profile.friendsCount ?? 0,
        postsCount: params.profile.postsCount ?? 0,
        gamesPlayed: params.profile.gamesPlayed,
        joinDate: params.profile.joinDate,
        privacy: params.profile.privacy,
      },
      appSettings: params.settings,
      savedPostIds: params.savedPostIds,
      safetySummary: {
        blockedCount: params.blockedCount,
        reportsCount: params.reportsCount,
      },
    },
    null,
    2,
  );
}

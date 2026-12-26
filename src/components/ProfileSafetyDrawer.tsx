import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Bookmark,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Cloud,
  Compass,
  Download,
  Eye,
  Film,
  Flame,
  ImagePlus,
  LifeBuoy,
  Lock,
  LogOut,
  MessageCircle,
  Play,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  UserRound,
  Users,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react';
import { COUNTRY_OPTIONS, INTEREST_OPTIONS, LANGUAGE_OPTIONS } from '../data/seedData';
import type {
  AuthAccountInfo,
  BlockedUserRecord,
  MessageRequestSetting,
  Person,
  PrivacyLevel,
  SafetyReport,
  UserProfile,
} from '../types';
import { getInitials, getStreakSnapshot } from '../utils/appLogic';
import { checkUsernameAvailability } from '../services/authProfileService';
import {
  deleteStorageObjectByPathOrUrl,
  uploadCompressedImageToStorage,
  type ProcessedImageResult,
} from '../services/storageMediaService';
import { clampCoverPositionY, validateImageFileCandidate, type CropPreset } from '../utils/mediaUploadLogic';
import { validateUsername } from '../utils/profileSyncLogic';
import {
  RINGTONE_OPTIONS,
  getSelectedRingtoneId,
  isHapticsEnabled,
  isHapticsSupported,
  isReactionSoundsEnabled,
  isSoundEffectsEnabled,
  playComboUpSound,
  playReactionFeedback,
  playTapSound,
  previewRingtone,
  setHapticsEnabled,
  setReactionSoundsEnabled,
  setSelectedRingtoneId,
  setSoundEffectsEnabled,
  triggerHaptic,
  type RingtoneId,
} from '../utils/soundEffects';
import {
  getCallNotificationPermission,
  isCallAlertsEnabled,
  isMessageAlertsEnabled,
  requestCallNotificationPermission,
  setCallAlertsEnabled,
  setMessageAlertsEnabled,
  showIncomingCallNotification,
  showMessageNotification,
  closeIncomingCallNotification,
} from '../utils/callNotification';
import {
  clearLastPushDiagnostic,
  fetchPushServerConfig,
  getCachedPushActive,
  getCachedPushServerConfig,
  getPushDiagnosticsSnapshot,
  isPushExplicitlyOptedOut,
  sendSelfTestWebPush,
  subscribeDeviceToWebPush,
  unsubscribeDeviceFromWebPush,
  type PushDiagnosticsSnapshot,
  type PushServerConfig,
} from '../services/pushService';
import {
  parseSavedPostIds,
  SAVED_POSTS_STORAGE_KEY,
} from '../utils/socialFeedLogic';
import {
  buildAccountDataExport,
  loadUserAppSettings,
  subscribeUserAppSettings,
  updateUserAppSettings,
  type AppTextSize,
  type UserAppSettings,
} from '../utils/userSettings';
import { submitSupportTicket } from '../services/adminService';
import type { SupportCategory } from '../utils/adminLogic';
import { Avatar } from './Avatar';
import { ImageCropModal } from './ImageCropModal';

interface ProfileSafetyDrawerProps {
  profile: UserProfile;
  authUser: AuthAccountInfo | null;
  authReady: boolean;
  authBusy: boolean;
  people: Person[];
  blockedIds: string[];
  blockedRecords?: BlockedUserRecord[];
  friendsCount?: number;
  incomingRequestsCount?: number;
  reports: SafetyReport[];
  onClose: () => void;
  onOpenExplore?: () => void;
  isStaffAccount?: boolean;
  onOpenAdmin?: () => void;
  onGoogleSignIn: () => Promise<void>;
  onOpenAuthPage?: () => void;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (next: UserProfile) => Promise<string | boolean | void> | void;
  onUnblockPerson: (personId: string) => void;
  onResetApp: () => void;
}

export const ProfileSafetyDrawer: React.FC<ProfileSafetyDrawerProps> = ({
  profile,
  authUser,
  authBusy,
  people,
  blockedIds,
  blockedRecords = [],
  friendsCount,
  incomingRequestsCount = 0,
  reports,
  onClose,
  onOpenExplore,
  isStaffAccount = false,
  onOpenAdmin,
  onGoogleSignIn,
  onOpenAuthPage,
  onSignOut,
  onUpdateProfile,
  onUnblockPerson,
  onResetApp,
}) => {
  const [section, setSection] = useState<'profile' | 'settings' | 'privacy' | 'safety'>('profile');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username || 'alex_orbit');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [savingProfile, setSavingProfile] = useState(false);
  const [bio, setBio] = useState(profile.bio);
  const [country, setCountry] = useState(profile.country);
  const [language, setLanguage] = useState(profile.language);
  const [interests, setInterests] = useState(profile.interests);
  const [coverPositionY, setCoverPositionY] = useState(() => clampCoverPositionY(profile.coverPositionY));
  const [loadedCoverUrl, setLoadedCoverUrl] = useState<string | null>(null);
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const [cropRequest, setCropRequest] = useState<{ file: File; preset: CropPreset } | null>(null);
  const [mediaBusy, setMediaBusy] = useState<CropPreset | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [supportCategory, setSupportCategory] = useState<SupportCategory>('feedback');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportNotice, setSupportNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => isSoundEffectsEnabled());
  const [reactionSoundsEnabled, setReactionSoundsEnabledState] = useState(() =>
    isReactionSoundsEnabled(),
  );
  const [hapticsEnabled, setHapticsEnabledState] = useState(() => isHapticsEnabled());
  const hapticsSupported = isHapticsSupported();
  const [callAlertsEnabled, setCallAlertsEnabledState] = useState(() => isCallAlertsEnabled());
  const [messageAlertsEnabled, setMessageAlertsEnabledState] = useState(() =>
    isMessageAlertsEnabled(),
  );
  const [notifPermission, setNotifPermission] = useState(() =>
    getCallNotificationPermission(),
  );
  const [testAlertStatus, setTestAlertStatus] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [pushConfig, setPushConfig] = useState<PushServerConfig | null>(() =>
    getCachedPushServerConfig(),
  );
  const [pushDiag, setPushDiag] = useState<PushDiagnosticsSnapshot | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState<boolean>(() => getCachedPushActive());
  const [pushChecking, setPushChecking] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [ringtoneId, setRingtoneId] = useState<RingtoneId>(() => getSelectedRingtoneId());
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() => loadUserAppSettings());
  const [savedPostIds, setSavedPostIds] = useState<string[]>(() => {
    try {
      return parseSavedPostIds(window.localStorage.getItem(SAVED_POSTS_STORAGE_KEY));
    } catch {
      return [];
    }
  });
  const [dataActionNote, setDataActionNote] = useState<string | null>(null);

  useEffect(() => {
    return subscribeUserAppSettings((next) => setAppSettings(next));
  }, []);

  const patchAppSettings = (patch: Partial<UserAppSettings>) => {
    const updated = updateUserAppSettings(patch);
    setAppSettings(updated);
  };

  const handleClearSaved = () => {
    try {
      window.localStorage.removeItem(SAVED_POSTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setSavedPostIds([]);
    setDataActionNote('Cleared saved posts and Reels.');
    window.setTimeout(() => setDataActionNote(null), 2800);
  };

  const handleDownloadData = () => {
    const json = buildAccountDataExport({
      profile,
      settings: appSettings,
      savedPostIds,
      blockedCount: blockedEntries.length,
      reportsCount: reports.length,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mastiloop-data-${(profile.username || 'profile').replace(/[^a-z0-9_-]/gi, '')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDataActionNote('Downloaded your profile & settings file.');
    window.setTimeout(() => setDataActionNote(null), 2800);
  };

  useEffect(() => {
    let active = true;
    setPushChecking(true);
    void fetchPushServerConfig(false).then(async (cfg) => {
      if (!active) return;
      setPushConfig(cfg);
      let snap = await getPushDiagnosticsSnapshot(cfg.publicKey, authUser?.uid);
      let sub = snap.hasLocalSub && !snap.keyMismatch && (!authUser?.uid || snap.firestoreSaved);
      if (
        !sub &&
        !isPushExplicitlyOptedOut() &&
        cfg.configured &&
        cfg.keyPairValid !== false &&
        authUser?.uid &&
        authUser.emailVerified &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        const res = await subscribeDeviceToWebPush(authUser.uid);
        if (res.ok) {
          sub = true;
          snap = await getPushDiagnosticsSnapshot(cfg.publicKey, authUser.uid);
        }
      }
      if (active) {
        // Only flip cached UI to OFF if SW actually responded and confirmed no active subscription
        if (sub || snap.swActive || isPushExplicitlyOptedOut()) {
          setPushSubscribed(sub);
        }
        setPushDiag(snap);
        setPushChecking(false);
      }
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid, authUser?.emailVerified, open, section]);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username || 'alex_orbit');
    setBio(profile.bio);
    setCountry(profile.country);
    setLanguage(profile.language);
    setInterests(profile.interests);
    setCoverPositionY(clampCoverPositionY(profile.coverPositionY));
  }, [profile]);

  useEffect(() => {
    const img = coverImgRef.current;
    if (profile.coverPhotoURL && img && img.complete && img.naturalWidth > 0) {
      setLoadedCoverUrl(profile.coverPhotoURL);
    }
  }, [profile.coverPhotoURL]);

  const coverLoaded = Boolean(profile.coverPhotoURL && loadedCoverUrl === profile.coverPhotoURL);
  const coverFailed = Boolean(profile.coverPhotoURL && failedCoverUrl === profile.coverPhotoURL);

  useEffect(() => {
    const normalizedCurrent = (profile.username || '').toLowerCase();
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!authUser || !cleaned || cleaned === normalizedCurrent) {
      setUsernameStatus('idle');
      return;
    }
    const validation = validateUsername(cleaned);
    if (!validation.valid) {
      setUsernameStatus('idle');
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(validation.normalized, authUser.uid)
        .then((res) => {
          setUsernameStatus(res.available ? 'available' : 'taken');
          if (!res.available && res.error) {
            setUsernameError(res.error);
          }
        })
        .catch(() => {
          setUsernameStatus('idle');
        });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [authUser, profile.username, username]);

  const streak = getStreakSnapshot(profile.streak);
  const resolvedFriendsCount = friendsCount ?? profile.friendsCount ?? people.filter((p) => p.isFriend).length;
  const resolvedPostsCount = profile.postsCount ?? 0;

  const blockedEntries = (() => {
    const map = new Map<string, { id: string; name: string; initials: string; color: string; photoURL?: string }>();
    for (const p of people) {
      if (blockedIds.includes(p.id) || (p.uid && blockedIds.includes(p.uid))) {
        const key = p.uid ?? p.id;
        map.set(key, {
          id: key,
          name: p.name,
          initials: p.initials,
          color: p.avatarColor,
          photoURL: p.photoURL,
        });
      }
    }
    for (const rec of blockedRecords) {
      if (!map.has(rec.blockedUid)) {
        map.set(rec.blockedUid, {
          id: rec.blockedUid,
          name: rec.blockedName,
          initials: getInitials(rec.blockedName),
          color: '#716D7D',
        });
      }
    }
    return Array.from(map.values());
  })();

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 5 ? [...prev, item] : prev,
    );
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedName = displayName.trim() || profile.displayName;
    const handleCheck = validateUsername(username);
    if (!handleCheck.valid) {
      setUsernameError(handleCheck.error || 'Please choose a valid username.');
      return;
    }
    if (usernameStatus === 'taken') {
      setUsernameError(`@${handleCheck.normalized} is already taken.`);
      return;
    }

    setUsernameError(null);
    setSaveError(null);
    setSavingProfile(true);
    try {
      const result = await onUpdateProfile({
        ...profile,
        username: handleCheck.normalized,
        displayName: cleanedName,
        avatarInitials: getInitials(cleanedName),
        bio: bio.trim(),
        country,
        language,
        coverPositionY: clampCoverPositionY(coverPositionY),
        interests: interests.length > 0 ? interests : ['Games'],
      });
      if (result === false) {
        setSaveError('Saved locally, but Firebase cloud sync did not complete. Please try again.');
      } else if (typeof result === 'string') {
        setSaveError(result);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSelectImageFile = (
    event: React.ChangeEvent<HTMLInputElement>,
    preset: CropPreset,
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const validation = validateImageFileCandidate(file);
    if (!validation.valid) {
      input.value = '';
      setMediaError(validation.error || 'Please choose a JPG, PNG, or WebP image.');
      return;
    }
    setMediaError(null);
    setCropRequest({ file, preset });
  };

  const handleConfirmCroppedImage = async (result: ProcessedImageResult) => {
    if (!cropRequest) return;
    const preset = cropRequest.preset;
    setCropRequest(null);
    setMediaBusy(preset);
    setMediaError(null);

    try {
      const previousUrl = preset === 'avatar' ? profile.photoURL : profile.coverPhotoURL;
      let nextUrl = result.previewDataUrl;

      if (authUser?.emailVerified) {
        const uploaded = await uploadCompressedImageToStorage({
          blob: result.blob,
          folder: preset === 'avatar' ? 'avatars' : 'covers',
          uid: authUser.uid,
          docId: `${preset}_${Date.now()}`,
        });
        nextUrl = uploaded.downloadUrl;
        if (previousUrl && previousUrl !== nextUrl) {
          void deleteStorageObjectByPathOrUrl(previousUrl);
        }
      }

      const nextProfile: UserProfile =
        preset === 'avatar'
          ? { ...profile, photoURL: nextUrl }
          : { ...profile, coverPhotoURL: nextUrl, coverPositionY: 50 };

      if (preset === 'cover') {
        setCoverPositionY(50);
      }
      const saveResult = await onUpdateProfile(nextProfile);
      if (typeof saveResult === 'string') {
        setMediaError(saveResult);
      }
    } catch (error) {
      setMediaError(
        error instanceof Error ? error.message : 'Unable to upload photo right now.',
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRemoveImage = async (preset: CropPreset) => {
    setMediaBusy(preset);
    setMediaError(null);
    try {
      const previousUrl = preset === 'avatar' ? profile.photoURL : profile.coverPhotoURL;
      if (authUser?.emailVerified && previousUrl) {
        void deleteStorageObjectByPathOrUrl(previousUrl);
      }
      const nextProfile: UserProfile =
        preset === 'avatar'
          ? { ...profile, photoURL: '' }
          : { ...profile, coverPhotoURL: '', coverPositionY: 50 };
      if (preset === 'cover') {
        setCoverPositionY(50);
      }
      await onUpdateProfile(nextProfile);
    } catch (error) {
      setMediaError(
        error instanceof Error ? error.message : 'Unable to remove photo right now.',
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const updatePrivacy = (patch: Partial<UserProfile['privacy']>) => {
    void onUpdateProfile({
      ...profile,
      privacy: { ...profile.privacy, ...patch },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#201C2B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
    >
      <div className="flex h-dvh w-full max-w-lg flex-col bg-white shadow-2xl pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#EFEBF9] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              initials={profile.avatarInitials}
              color={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              shape="circle"
              alt={profile.displayName}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="profile-drawer-title" className="truncate font-display text-lg font-semibold text-[#201C2B]">
                  {profile.displayName}
                </h2>
                <span
                  data-testid="profile-header-streak-badge"
                  aria-label={
                    streak.activeToday
                      ? `Daily streak: ${streak.displayCount} ${streak.displayCount === 1 ? 'day' : 'days'}, checked in today`
                      : `Daily streak: ${streak.displayCount} ${streak.displayCount === 1 ? 'day' : 'days'}, check in today`
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#F5D67B] bg-[#FFF6DC] px-2.5 py-0.5 text-xs font-semibold text-[#201C2B] tabular-nums whitespace-nowrap"
                >
                  <Flame className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                  <span>{streak.displayCount}d streak</span>
                  {streak.activeToday && <Check className="h-3 w-3 text-[#2BAE7B]" aria-hidden="true" />}
                </span>
              </div>
              <p className="truncate text-sm text-[#716D7D]">
                @{profile.username || 'alex_orbit'} · {profile.country} · {profile.language}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile and safety menu"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 border-b border-[#EFEBF9] bg-[#F8F7FC] px-3 py-2">
          {[
            { id: 'profile' as const, label: 'Profile', Icon: UserRound },
            { id: 'settings' as const, label: 'Settings', Icon: SlidersHorizontal },
            { id: 'privacy' as const, label: 'Privacy', Icon: Lock },
            { id: 'safety' as const, label: 'Safety', Icon: ShieldCheck },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-pressed={section === id}
              className={`relative inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm sm:gap-1.5 ${
                section === id ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E] hover:text-[#201C2B]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{label}</span>
              {id === 'settings' && incomingRequestsCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6C4CF1] px-1 text-[10px] font-bold text-white tabular-nums">
                  {incomingRequestsCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {section === 'profile' && (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
              <div className="rounded-2xl border border-[#E7E3F3] bg-white overflow-hidden">
                <div className="relative aspect-[16/5] min-h-[116px] max-h-[168px] w-full bg-gradient-to-r from-[#6C4CF1] via-[#8368F7] to-[#22C7B8]">
                  {!profile.coverPhotoURL && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.22),transparent_55%),radial-gradient(circle_at_85%_80%,rgba(255,255,255,0.18),transparent_45%)]"
                    />
                  )}
                  {profile.coverPhotoURL && !coverFailed && (
                    <>
                      {!coverLoaded && (
                        <div className="absolute inset-0 animate-pulse bg-[#E7E3F3]" />
                      )}
                      <img
                        ref={coverImgRef}
                        src={profile.coverPhotoURL}
                        alt={`${profile.displayName} cover banner`}
                        referrerPolicy="no-referrer"
                        onLoad={() => setLoadedCoverUrl(profile.coverPhotoURL || null)}
                        onError={() => setFailedCoverUrl(profile.coverPhotoURL || null)}
                        style={{ objectPosition: `50% ${coverPositionY}%` }}
                        className={`h-full w-full object-cover transition-opacity duration-200 ${
                          coverLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </>
                  )}
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={mediaBusy !== null}
                      data-testid="upload-cover-button"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[#201C2B]/75 px-3 text-xs font-semibold text-white backdrop-blur-xs hover:bg-[#201C2B] disabled:opacity-60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {mediaBusy === 'cover'
                        ? 'Saving…'
                        : profile.coverPhotoURL
                          ? 'Change cover'
                          : 'Add cover'}
                    </button>
                    {profile.coverPhotoURL && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveImage('cover')}
                        disabled={mediaBusy !== null}
                        aria-label="Remove cover photo"
                        data-testid="remove-cover-button"
                        className="inline-flex min-h-[34px] items-center justify-center rounded-xl bg-[#201C2B]/75 px-2.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-[#D93D43] disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onClick={(e) => {
                      e.currentTarget.value = '';
                    }}
                    onChange={(e) => handleSelectImageFile(e, 'cover')}
                    className="hidden"
                    aria-label="Upload cover picture"
                    data-testid="cover-file-input"
                  />
                </div>

                <div className="px-4 pb-4">
                  <div className="-mt-8 flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-end gap-3">
                      <div className="flex shrink-0 items-center justify-center rounded-full border-4 border-white bg-white shadow-xs">
                        <Avatar
                          initials={profile.avatarInitials}
                          color={profile.avatarColor}
                          photoUrl={profile.photoURL}
                          size="xl"
                          shape="circle"
                          alt={profile.displayName}
                        />
                      </div>
                      <div className="pb-1 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          disabled={mediaBusy !== null}
                          data-testid="upload-avatar-button"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
                        >
                          <Camera className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                          {mediaBusy === 'avatar'
                            ? 'Saving…'
                            : profile.photoURL
                              ? 'Change photo'
                              : 'Upload photo'}
                        </button>
                        {profile.photoURL && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveImage('avatar')}
                            disabled={mediaBusy !== null}
                            data-testid="remove-avatar-button"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-2.5 text-xs font-semibold text-[#D93D43] hover:bg-[#FFE6E7] disabled:opacity-60"
                          >
                            Remove
                          </button>
                        )}
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onClick={(e) => {
                            e.currentTarget.value = '';
                          }}
                          onChange={(e) => handleSelectImageFile(e, 'avatar')}
                          className="hidden"
                          aria-label="Upload profile picture"
                          data-testid="avatar-file-input"
                        />
                      </div>
                    </div>
                  </div>

                  {profile.coverPhotoURL && (
                    <div className="mt-3 flex items-center gap-3 rounded-xl bg-[#F8F7FC] px-3 py-2">
                      <label htmlFor="cover-pos-y" className="text-xs font-semibold text-[#524E5E] whitespace-nowrap">
                        Cover focus
                      </label>
                      <input
                        id="cover-pos-y"
                        type="range"
                        min={0}
                        max={100}
                        value={coverPositionY}
                        onChange={(e) => setCoverPositionY(Number(e.target.value))}
                        className="flex-1 accent-[#6C4CF1]"
                      />
                      <span className="text-xs font-medium text-[#716D7D] tabular-nums w-9 text-right">
                        {coverPositionY}%
                      </span>
                    </div>
                  )}

                  {mediaError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
                    >
                      {mediaError}
                    </p>
                  )}
                </div>
              </div>

              {onOpenExplore && (
                <button
                  type="button"
                  onClick={onOpenExplore}
                  data-testid="profile-open-explore"
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E4DDF8] bg-[#F3F0FF] px-4 py-3 text-left transition-colors hover:bg-[#EAE4FF]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#6C4CF1] shadow-2xs">
                      <Compass className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#201C2B]">
                        Explore people &amp; communities
                      </p>
                      <p className="truncate text-xs text-[#524E5E]">
                        {incomingRequestsCount > 0
                          ? `${incomingRequestsCount} pending friend ${incomingRequestsCount === 1 ? 'request' : 'requests'}`
                          : 'Discover friends, circles, and nearby people'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {incomingRequestsCount > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6C4CF1] px-1.5 text-[11px] font-bold text-white tabular-nums">
                        {incomingRequestsCount}
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  </div>
                </button>
              )}

              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#201C2B]">
                      <Cloud
                        className={`h-4 w-4 shrink-0 ${authUser ? 'text-[#2BAE7B]' : 'text-[#6C4CF1]'}`}
                        aria-hidden="true"
                      />
                      {authUser ? 'Account synced' : 'Local preview account'}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#716D7D] break-words">
                      {authUser
                        ? `${authUser.email || authUser.uid} · Online`
                        : 'Log in with your email & password or Google to save across devices.'}
                    </p>
                  </div>
                  {authUser ? (
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      disabled={authBusy}
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Log out
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {onOpenAuthPage && (
                        <button
                          type="button"
                          onClick={onOpenAuthPage}
                          disabled={authBusy}
                          className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                        >
                          Log in / Sign up
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onGoogleSignIn()}
                        disabled={authBusy}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
                      >
                        {authBusy ? 'Connecting…' : 'Google'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5" data-testid="profile-stats-grid">
                <div className="rounded-2xl border border-[#E7E3F3] bg-white p-3 text-center">
                  <p className="font-display text-lg font-semibold text-[#201C2B] tabular-nums">
                    {resolvedFriendsCount}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#716D7D]">
                    <Users className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                    Friends
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E7E3F3] bg-white p-3 text-center">
                  <p className="font-display text-lg font-semibold text-[#201C2B] tabular-nums">
                    {resolvedPostsCount}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#716D7D]">Posts</p>
                </div>
                <div className="rounded-2xl border border-[#E7E3F3] bg-white p-3 text-center">
                  <p className="font-display text-sm font-semibold text-[#201C2B] leading-tight">
                    {(() => {
                      const label = (profile.joinDate || 'Joined Recently').replace(/^Joined\s+/i, '');
                      return label.charAt(0).toUpperCase() + label.slice(1);
                    })()}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#716D7D]">
                    <Calendar className="h-3.5 w-3.5 text-[#22C7B8]" aria-hidden="true" />
                    Joined
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F3F0FF] p-4 space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[#201C2B]">
                  <Award className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  Your badges ({profile.badges.length})
                </p>
                <p className="text-sm text-[#524E5E]">{profile.badges.join(' · ')}</p>
                <p className="text-xs text-[#716D7D] tabular-nums">
                  {profile.gamesPlayed} games played together · Current streak: {streak.displayCount}d (Best: {streak.bestCount}d)
                </p>
                <p className={`text-xs font-medium ${streak.activeToday ? 'text-[#175B40]' : 'text-[#7A5600]'}`}>
                  {streak.activeToday
                    ? 'Today’s check-in is complete — see you tomorrow!'
                    : 'Complete a daily check-in, mini-game, or message today to extend your streak.'}
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="prof-username" className="block text-sm font-semibold text-[#201C2B]">
                    Username
                  </label>
                  {authUser && usernameStatus === 'checking' && (
                    <span className="text-xs text-[#716D7D]">Checking…</span>
                  )}
                  {authUser && usernameStatus === 'available' && !usernameError && (
                    <span className="text-xs font-semibold text-[#175B40]">Available</span>
                  )}
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-[#716D7D]">
                    @
                  </span>
                  <input
                    id="prof-username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/^@+/, ''));
                      setUsernameError(null);
                    }}
                    className="min-h-[46px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] pl-8 pr-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                  />
                </div>
                {usernameError && (
                  <p className="mt-1 text-xs font-medium text-[#D93D43]" role="alert">
                    {usernameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prof-name" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                  Display name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="min-h-[46px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prof-bio" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                  Short bio
                </label>
                <textarea
                  id="prof-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 py-2.5 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-country" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                    Broad region
                  </label>
                  <select
                    id="prof-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-lang" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                    Language
                  </label>
                  <select
                    id="prof-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-[#201C2B] mb-2">
                  Interests (up to 5)
                </p>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        aria-pressed={active}
                        className={`min-h-[38px] rounded-xl border px-3.5 text-sm font-medium ${
                          active
                            ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                            : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {saveError && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#F5D67B] bg-[#FFF8E1] px-3.5 py-2.5 text-xs font-medium text-[#7A5600]"
                >
                  {saveError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[46px] w-full rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
              >
                {savingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          )}

          {section === 'settings' && (
            <div className="space-y-5">
              {isStaffAccount && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  data-testid="settings-open-admin"
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#C9C1F6] bg-[#F3F0FF] px-4 py-3 text-left transition-colors hover:bg-[#EAE4FF]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] text-white">
                      <Shield className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-[#201C2B]">
                        Admin Dashboard
                      </span>
                      <span className="block truncate text-xs text-[#5A4B9B]">
                        Moderation, users, analytics &amp; system controls
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5A4B9B]" aria-hidden="true" />
                </button>
              )}

              {/* Discovery & Explore */}
              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201C2B]">Discovery &amp; Social</h3>
                  <p className="text-xs text-[#716D7D]">
                    Find new friends, join communities, and choose your default sharing audience.
                  </p>
                </div>

                {onOpenExplore && (
                  <button
                    type="button"
                    onClick={onOpenExplore}
                    data-testid="settings-open-explore"
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-[#DDD7EE] bg-white px-3.5 py-2.5 text-left transition-colors hover:bg-[#F3F0FF]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3F0FF] text-[#6C4CF1]">
                        <Compass className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Explore
                        </span>
                        <span className="block truncate text-xs text-[#716D7D]">
                          {incomingRequestsCount > 0
                            ? `${incomingRequestsCount} friend ${incomingRequestsCount === 1 ? 'request' : 'requests'} waiting`
                            : 'Meet people, communities & friend requests'}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {incomingRequestsCount > 0 && (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6C4CF1] px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {incomingRequestsCount}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 text-[#716D7D]" aria-hidden="true" />
                    </div>
                  </button>
                )}

                <div className="rounded-xl border border-[#E7E3F3] bg-white p-3.5 space-y-2">
                  <label htmlFor="set-default-audience" className="block text-sm font-semibold text-[#201C2B]">
                    Default audience for new posts &amp; Reels
                  </label>
                  <select
                    id="set-default-audience"
                    value={appSettings.defaultPostVisibility}
                    onChange={(e) =>
                      patchAppSettings({
                        defaultPostVisibility: e.target.value as 'public' | 'friends',
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                  >
                    <option value="public">Public (everyone on MastiLoop)</option>
                    <option value="friends">Friends only</option>
                  </select>
                </div>
              </div>

              {/* Posts, Reels & Media */}
              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201C2B]">Posts, Reels &amp; Media</h3>
                  <p className="text-xs text-[#716D7D]">
                    Facebook &amp; Instagram style playback and interaction controls.
                  </p>
                </div>

                <div className="divide-y divide-[#E7E3F3] rounded-xl border border-[#E7E3F3] bg-white">
                  <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 p-3.5">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF0F0] text-[#D94A4F]">
                        <Film className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-[#201C2B]">Autoplay Reels</span>
                        <span className="block text-xs text-[#716D7D]">
                          Play videos automatically while scrolling Reels.
                        </span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appSettings.reelsAutoplay}
                      onChange={(e) => patchAppSettings({ reelsAutoplay: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
                    />
                  </label>

                  <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 p-3.5">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F0FF] text-[#6C4CF1]">
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-[#201C2B]">Start Reels muted</span>
                        <span className="block text-xs text-[#716D7D]">
                          Begin playback without sound until you tap unmute.
                        </span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appSettings.reelsStartMuted}
                      onChange={(e) => patchAppSettings({ reelsStartMuted: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
                    />
                  </label>

                  <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 p-3.5">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF1F2] text-[#E11D48]">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-[#201C2B]">Double-tap to like</span>
                        <span className="block text-xs text-[#716D7D]">
                          Quickly like photos and Reels with a double tap.
                        </span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appSettings.doubleTapToLike}
                      onChange={(e) => patchAppSettings({ doubleTapToLike: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
                    />
                  </label>

                  <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 p-3.5">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9FBF8] text-[#0E9A8E]">
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-[#201C2B]">Data saver mode</span>
                        <span className="block text-xs text-[#716D7D]">
                          Wait to load feed videos until you press play.
                        </span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appSettings.dataSaver}
                      onChange={(e) => patchAppSettings({ dataSaver: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
                    />
                  </label>
                </div>
              </div>

              {/* Appearance & Accessibility */}
              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201C2B]">Appearance &amp; Accessibility</h3>
                  <p className="text-xs text-[#716D7D]">
                    Theme automatically follows your phone or computer Light/Dark setting.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E7E3F3] bg-white p-3.5 space-y-3">
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#201C2B]">
                      <Type className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                      Text size
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8F7FC] p-1">
                      {(
                        [
                          { id: 'compact', label: 'Compact' },
                          { id: 'normal', label: 'Default' },
                          { id: 'large', label: 'Large' },
                        ] as { id: AppTextSize; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchAppSettings({ textSize: opt.id })}
                          aria-pressed={appSettings.textSize === opt.id}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                            appSettings.textSize === opt.id
                              ? 'bg-white text-[#6C4CF1] shadow-2xs'
                              : 'text-[#524E5E] hover:text-[#201C2B]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 border-t border-[#F1EEF8] pt-3">
                    <span>
                      <span className="block text-sm font-semibold text-[#201C2B]">Reduce animations</span>
                      <span className="block text-xs text-[#716D7D]">
                        Use calmer transitions across feeds, badges, and buttons.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appSettings.reducedMotion}
                      onChange={(e) => patchAppSettings({ reducedMotion: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
                    />
                  </label>
                </div>
              </div>

              {/* Your Activity & Data */}
              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201C2B]">Your Activity &amp; Data</h3>
                  <p className="text-xs text-[#716D7D]">
                    Manage saved bookmarks or download a copy of your profile and preferences.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E7E3F3] bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF6DC] text-[#9A6B00]">
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#201C2B]">Saved posts &amp; Reels</p>
                        <p className="text-xs text-[#716D7D] tabular-nums">
                          {savedPostIds.length} {savedPostIds.length === 1 ? 'item' : 'items'} bookmarked
                        </p>
                      </div>
                    </div>
                    {savedPostIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearSaved}
                        className="min-h-[36px] rounded-lg border border-[#DDD7EE] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadData}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                  >
                    <Download className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                    Download your information (JSON)
                  </button>

                  {dataActionNote && (
                    <p className="text-center text-xs font-medium text-[#175B40]">
                      {dataActionNote}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[#716D7D]">
                You are always in control. Changes apply immediately.
              </p>

              <div className="rounded-2xl border border-[#E7E3F3] p-4 space-y-2">
                <label htmlFor="set-discover" className="block text-sm font-semibold text-[#201C2B]">
                  Who can find me in Explore
                </label>
                <select
                  id="set-discover"
                  value={profile.privacy.discoverableBy}
                  onChange={(e) => updatePrivacy({ discoverableBy: e.target.value as PrivacyLevel })}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                >
                  <option value="everyone">Everyone (broad region only)</option>
                  <option value="friends">Friends only</option>
                  <option value="nobody">Hidden</option>
                </select>
              </div>

              <div className="rounded-2xl border border-[#E7E3F3] p-4 space-y-2">
                <label htmlFor="set-msg" className="block text-sm font-semibold text-[#201C2B]">
                  Messages from new people
                </label>
                <select
                  id="set-msg"
                  value={profile.privacy.messageRequests}
                  onChange={(e) =>
                    updatePrivacy({ messageRequests: e.target.value as MessageRequestSetting })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                >
                  <option value="requests">Send to Message Requests first</option>
                  <option value="friends">Friends only</option>
                </select>
              </div>

              <div className="rounded-2xl border border-[#E7E3F3] p-4 space-y-2">
                <label htmlFor="set-calls" className="block text-sm font-semibold text-[#201C2B]">
                  Who can call me
                </label>
                <select
                  id="set-calls"
                  value={profile.privacy.callsAllowedFrom}
                  onChange={(e) => updatePrivacy({ callsAllowedFrom: e.target.value as PrivacyLevel })}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                >
                  <option value="friends">Friends only</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>

              <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E7E3F3] p-4">
                <div>
                  <span className="block text-sm font-semibold text-[#201C2B]">
                    Show activity status
                  </span>
                  <span className="block text-sm text-[#716D7D]">
                    Share when you’re playing a game with friends.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={profile.privacy.showActivityStatus}
                  onChange={(e) => updatePrivacy({ showActivityStatus: e.target.checked })}
                  className="h-5 w-5 accent-[#6C4CF1]"
                />
              </label>

              <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E7E3F3] p-4">
                <div>
                  <span className="block text-sm font-semibold text-[#201C2B]">
                    Read receipts
                  </span>
                  <span className="block text-sm text-[#716D7D]">
                    Let friends see when you’ve viewed messages.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={appSettings.showReadReceipts}
                  onChange={(e) => patchAppSettings({ showReadReceipts: e.target.checked })}
                  className="h-5 w-5 accent-[#6C4CF1]"
                />
              </label>

              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#201C2B]">Sound &amp; Haptics</h3>
                    <p className="text-xs text-[#716D7D]">
                      Customize audio and touch feedback for multiplayer games and reactions.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#E7E3F3] rounded-xl border border-[#E7E3F3] bg-white">
                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <label
                      htmlFor="set-game-sounds"
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1ECFF] text-[#6C4CF1]">
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Game &amp; UI sound effects
                        </span>
                        <span className="block text-xs text-[#716D7D]">
                          Chimes for turns, combos, wins, invites, and button taps.
                        </span>
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playComboUpSound();
                        }}
                        disabled={!soundEnabled}
                        className="rounded-lg border border-[#DDD7EE] px-2.5 py-1.5 text-xs font-semibold text-[#4B3A99] transition-colors hover:bg-[#F3F0FF] disabled:opacity-40"
                      >
                        Test
                      </button>
                      <input
                        id="set-game-sounds"
                        type="checkbox"
                        checked={soundEnabled}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setSoundEnabled(next);
                          setSoundEffectsEnabled(next);
                          if (next) playTapSound();
                        }}
                        className="h-5 w-5 accent-[#6C4CF1]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <label
                      htmlFor="set-reaction-sounds"
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF1F2] text-[#E11D48]">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Reaction sounds
                        </span>
                        <span className="block text-xs text-[#716D7D]">
                          Playful pops and sparkles when liking posts or reacting in chat.
                        </span>
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playReactionFeedback('❤️');
                        }}
                        disabled={!reactionSoundsEnabled}
                        className="rounded-lg border border-[#DDD7EE] px-2.5 py-1.5 text-xs font-semibold text-[#4B3A99] transition-colors hover:bg-[#F3F0FF] disabled:opacity-40"
                      >
                        Test
                      </button>
                      <input
                        id="set-reaction-sounds"
                        type="checkbox"
                        checked={reactionSoundsEnabled}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setReactionSoundsEnabledState(next);
                          setReactionSoundsEnabled(next);
                          if (next) playReactionFeedback('❤️');
                        }}
                        className="h-5 w-5 accent-[#6C4CF1]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <label
                      htmlFor="set-haptics"
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9FBF8] text-[#0E9A8E]">
                        <Vibrate className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Haptic feedback
                        </span>
                        <span className="block text-xs text-[#716D7D]">
                          Gentle vibrations for game moves, wins, reactions, and invites.
                        </span>
                        {!hapticsSupported && (
                          <span className="mt-1 block text-[11px] text-[#8E899B]">
                            Device vibration isn’t supported in this browser; setting saves for mobile.
                          </span>
                        )}
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('celebrate');
                        }}
                        disabled={!hapticsEnabled || !hapticsSupported}
                        className="rounded-lg border border-[#DDD7EE] px-2.5 py-1.5 text-xs font-semibold text-[#4B3A99] transition-colors hover:bg-[#F3F0FF] disabled:opacity-40"
                      >
                        Test
                      </button>
                      <input
                        id="set-haptics"
                        type="checkbox"
                        checked={hapticsEnabled}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setHapticsEnabledState(next);
                          setHapticsEnabled(next);
                          if (next) triggerHaptic('medium');
                        }}
                        className="h-5 w-5 accent-[#6C4CF1]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC]/70 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201C2B]">
                    Calls &amp; Message Notifications
                  </h3>
                  <p className="text-xs text-[#716D7D]">
                    Get Messenger-style call &amp; chat banners, vibration, and ringtones in your installed app.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E7E3F3] bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="set-call-alerts"
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E9FBF8] text-[#0E9A8E]">
                        <BellRing className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Voice &amp; video call alerts
                        </span>
                        <span className="block text-xs text-[#716D7D]">
                          Show Answer &amp; Decline notification banners when a call comes in.
                        </span>
                      </span>
                    </label>
                    <input
                      id="set-call-alerts"
                      type="checkbox"
                      checked={callAlertsEnabled}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        setCallAlertsEnabledState(next);
                        setCallAlertsEnabled(next);
                        if (!next) return;
                        let perm = notifPermission;
                        if (perm === 'default') {
                          perm = await requestCallNotificationPermission();
                          setNotifPermission(perm);
                        }
                        if (perm === 'granted' && authUser?.uid && authUser.emailVerified) {
                          setPushBusy(true);
                          const res = await subscribeDeviceToWebPush(authUser.uid);
                          setPushSubscribed(res.ok);
                          setPushBusy(false);
                        }
                      }}
                      className="h-5 w-5 accent-[#6C4CF1]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#F1EEF8] pt-3">
                    <label
                      htmlFor="set-message-alerts"
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F0FF] text-[#6C4CF1]">
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#201C2B]">
                          Message notifications
                        </span>
                        <span className="block text-xs text-[#716D7D]">
                          Notify you when a new chat message arrives outside the open chat.
                        </span>
                      </span>
                    </label>
                    <input
                      id="set-message-alerts"
                      type="checkbox"
                      checked={messageAlertsEnabled}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        setMessageAlertsEnabledState(next);
                        setMessageAlertsEnabled(next);
                        if (!next) return;
                        let perm = notifPermission;
                        if (perm === 'default') {
                          perm = await requestCallNotificationPermission();
                          setNotifPermission(perm);
                        }
                        if (perm === 'granted' && authUser?.uid && authUser.emailVerified) {
                          setPushBusy(true);
                          const res = await subscribeDeviceToWebPush(authUser.uid, { explicit: true });
                          setPushSubscribed(res.ok);
                          setPushBusy(false);
                        }
                      }}
                      className="h-5 w-5 accent-[#6C4CF1]"
                    />
                  </div>

                  {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3F0FF] px-3 py-2.5">
                      <span className="text-xs text-[#4B3A99]">
                        {notifPermission === 'denied'
                          ? 'Notifications are blocked in browser/phone settings.'
                          : 'Allow notifications for incoming call and message alerts.'}
                      </span>
                      {notifPermission === 'default' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const perm = await requestCallNotificationPermission();
                            setNotifPermission(perm);
                            if (perm === 'granted') {
                              setCallAlertsEnabledState(true);
                              setCallAlertsEnabled(true);
                              setMessageAlertsEnabledState(true);
                              setMessageAlertsEnabled(true);
                              if (authUser?.uid && authUser.emailVerified) {
                                setPushBusy(true);
                                const res = await subscribeDeviceToWebPush(authUser.uid, { explicit: true });
                                setPushSubscribed(res.ok);
                                setPushBusy(false);
                              }
                            }
                          }}
                          className="min-h-[34px] rounded-lg bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB]"
                        >
                          Enable notifications
                        </button>
                      )}
                    </div>
                  )}

                  {notifPermission === 'granted' && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#F1EEF8] pt-3">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await showMessageNotification({
                            conversationId: 'test-preview',
                            senderName: 'MastiLoop Test',
                            text: 'Chat message notification is working!',
                          });
                          setTestAlertStatus(
                            ok ? 'Test message notification sent.' : 'Enable message alerts first.',
                          );
                          window.setTimeout(() => setTestAlertStatus(null), 3000);
                        }}
                        className="min-h-[34px] rounded-lg border border-[#DDD7EE] bg-[#FAF9FE] px-3 text-xs font-semibold text-[#4B3A99] hover:bg-[#F3F0FF]"
                      >
                        Test message alert
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await showIncomingCallNotification({
                            callId: 'test-call-preview',
                            mode: 'video',
                            callerName: 'MastiLoop Test',
                          });
                          setTestAlertStatus(
                            ok ? 'Test video call alert sent.' : 'Enable call alerts first.',
                          );
                          window.setTimeout(() => {
                            closeIncomingCallNotification();
                            setTestAlertStatus(null);
                          }, 4500);
                        }}
                        className="min-h-[34px] rounded-lg border border-[#CBEEDA] bg-[#F1FBF6] px-3 text-xs font-semibold text-[#175B40] hover:bg-[#E1F7EC]"
                      >
                        Test call alert
                      </button>
                      {testAlertStatus && (
                        <span className="text-[11px] font-medium text-[#0E9A8E]">
                          {testAlertStatus}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="border-t border-[#F1EEF8] pt-3 space-y-2">
                    <p className="text-xs font-semibold text-[#201C2B]">Choose ringtone</p>
                    <div className="space-y-1.5">
                      {RINGTONE_OPTIONS.map((opt) => {
                        const active = ringtoneId === opt.id;
                        return (
                          <div
                            key={opt.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                              active
                                ? 'border-[#6C4CF1] bg-[#F3F0FF]'
                                : 'border-[#E7E3F3] bg-[#FAF9FE]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRingtoneId(opt.id);
                                setSelectedRingtoneId(opt.id);
                                previewRingtone(opt.id);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block text-sm font-semibold text-[#201C2B]">
                                {opt.label}
                              </span>
                              <span className="block text-xs text-[#716D7D]">
                                {opt.description}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Preview ${opt.label} ringtone`}
                              onClick={() => previewRingtone(opt.id)}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD7EE] bg-white text-[#6C4CF1] hover:bg-[#F3F0FF]"
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 rounded-xl border border-[#E7E3F3] bg-[#FAF9FE] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#201C2B]">
                          Background &amp; closed-app alerts
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {pushConfig?.configured && pushConfig.keyPairValid !== false && authUser?.uid && authUser.emailVerified && notifPermission === 'granted' && pushSubscribed && (
                            <>
                              <button
                                type="button"
                                disabled={pushBusy}
                                onClick={async () => {
                                  setPushBusy(true);
                                  const res = await sendSelfTestWebPush(authUser.uid);
                                  setPushStatus(
                                    res.ok
                                      ? `Test push sent (${res.sent} device)${res.warning === 'list_denied_get_ok' ? ' — list rule denied, single-doc OK' : '!'}`
                                      : res.error || 'Could not send test push.',
                                  );
                                  const snap = await getPushDiagnosticsSnapshot(pushConfig.publicKey, authUser.uid);
                                  setPushDiag(snap);
                                  setPushBusy(false);
                                }}
                                className="min-h-[30px] rounded-lg border border-[#CBEEDA] bg-[#F1FBF6] px-2.5 text-[11px] font-semibold text-[#175B40] hover:bg-[#E1F7EC] disabled:opacity-60"
                              >
                                Test push
                              </button>
                              <button
                                type="button"
                                disabled={pushBusy}
                                onClick={() => {
                                  setPushBusy(true);
                                  setPushStatus('Close or lock the app now — real alert arrives in 5s!');
                                  void sendSelfTestWebPush(authUser.uid, {
                                    delaySec: 5,
                                    kind: 'message',
                                  }).then(async (res) => {
                                    setPushStatus(
                                      res.ok
                                        ? `Closed-app test push sent (${res.sent} device)${res.warning === 'list_denied_get_ok' ? ' — list rule denied, single-doc OK' : '!'}`
                                        : res.error || 'Closed-app test failed.',
                                    );
                                    const snap = await getPushDiagnosticsSnapshot(pushConfig.publicKey, authUser.uid);
                                    setPushDiag(snap);
                                    setPushBusy(false);
                                  });
                                }}
                                className="min-h-[30px] rounded-lg border border-[#6C4CF1]/30 bg-[#F3F0FF] px-2.5 text-[11px] font-semibold text-[#4B3A99] hover:bg-[#E9E2FF] disabled:opacity-60"
                              >
                                Test closed (5s)
                              </button>
                            </>
                          )}
                          {pushConfig?.configured && authUser?.uid && authUser.emailVerified && notifPermission === 'granted' && (
                            <button
                              type="button"
                              disabled={pushBusy}
                              onClick={async () => {
                                setPushBusy(true);
                                if (pushSubscribed) {
                                  await unsubscribeDeviceFromWebPush(authUser.uid);
                                  setPushSubscribed(false);
                                  setPushStatus('Turned off on this device.');
                                } else {
                                  const res = await subscribeDeviceToWebPush(authUser.uid, { explicit: true });
                                  setPushSubscribed(res.ok);
                                  setPushStatus(
                                    res.ok
                                      ? 'Background alerts active on this device!'
                                      : res.error || 'Could not enable alerts on this browser.',
                                  );
                                }
                                const snap = await getPushDiagnosticsSnapshot(pushConfig.publicKey, authUser.uid);
                                setPushDiag(snap);
                                setPushBusy(false);
                              }}
                              className="min-h-[30px] rounded-lg border border-[#DDD7EE] bg-white px-2.5 text-[11px] font-semibold text-[#4B3A99] hover:bg-[#F3F0FF] disabled:opacity-60"
                            >
                              {pushBusy
                                ? 'Syncing…'
                                : pushSubscribed
                                  ? 'Turn off'
                                  : pushChecking
                                    ? 'Checking…'
                                    : 'Turn on'}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#716D7D]">
                        {notifPermission === 'unsupported'
                          ? 'On mobile browsers (especially iPhone Safari), tap Share → Add to Home Screen, then open the installed app to enable mobile & closed-app notifications.'
                          : pushConfig === null
                            ? 'Checking notification status…'
                            : !pushConfig.configured
                              ? 'Background alerts are not enabled on this server yet.'
                              : pushConfig.keyPairValid === false
                                ? 'Server VAPID public and private keys do not match. Update both keys together in server settings.'
                                : !authUser?.emailVerified
                                  ? 'Sign in to automatically get call and message alerts when the app is closed.'
                                  : pushSubscribed
                                    ? 'Active on this device. Tap Test closed (5s), then close or lock your phone right away to verify wake-up.'
                                    : pushChecking
                                      ? 'Checking background alert status on this device…'
                                      : 'Tap Allow on the alert banner or Enable notifications above to turn on mobile & closed-app alerts.'}
                      </p>
                      {pushConfig && authUser?.emailVerified && notifPermission !== 'unsupported' && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[#E7E3F3] pt-2 text-[10px] font-medium text-[#716D7D]">
                          <span className={pushConfig.configured && pushConfig.keyPairValid !== false ? 'text-[#175B40]' : 'text-[#D93D43]'}>
                            Server keys: {pushConfig.configured ? (pushConfig.keyPairValid === false ? 'Mismatch' : 'OK') : 'Missing'}
                          </span>
                          <span className={pushDiag?.swActive ? 'text-[#175B40]' : 'text-[#B45309]'}>
                            Worker: {pushDiag?.swActive ? 'Active' : 'Not ready'}
                          </span>
                          <span className={pushDiag?.firestoreSaved ? 'text-[#175B40]' : 'text-[#B45309]'}>
                            Device saved: {pushDiag?.firestoreSaved ? 'Yes' : 'No'}
                          </span>
                          {!pushDiag?.registrySaved && pushDiag?.listOk !== null && pushDiag?.listOk !== undefined && (
                            <span className={pushDiag.listOk ? 'text-[#175B40]' : 'text-[#D93D43]'}>
                              List: {pushDiag.listOk ? 'OK' : 'Denied'}
                            </span>
                          )}
                        </div>
                      )}
                      {(pushStatus || pushDiag?.lastPush) && (
                        <div
                          role="status"
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold space-y-1 ${
                            (pushStatus ? /fail|mismatch|error|expired|not|0 device|rejected|denied/i.test(pushStatus) : !pushDiag?.lastPush?.ok)
                              ? 'border-[#F5C5C7] bg-[#FFF0F0] text-[#B4232A]'
                              : 'border-[#DDD7EE] bg-white text-[#524E5E]'
                          }`}
                        >
                          <p>{pushStatus || pushDiag?.lastPush?.label}</p>
                          {!pushStatus && pushDiag?.lastPush && (
                            <div className="flex items-center justify-between gap-2 text-[10px] font-medium opacity-80">
                              <span>
                                Logged{' '}
                                {new Date(pushDiag.lastPush.atMs).toLocaleTimeString([], {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  clearLastPushDiagnostic();
                                  setPushDiag((prev) => (prev ? { ...prev, lastPush: null } : null));
                                }}
                                className="underline hover:opacity-100"
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'safety' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#F1FBF6] border border-[#CBEEDA] p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#175B40]">Community guidelines</h3>
                <ul className="list-disc pl-5 text-sm text-[#276B4F] space-y-1">
                  <li>Be warm, respectful, and patient across languages.</li>
                  <li>Adults 18+ only. Report suspected underage accounts right away.</li>
                  <li>Never share private addresses, passwords, or financial details.</li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#201C2B]">
                  Blocked users ({blockedEntries.length})
                </h3>
                {blockedEntries.length === 0 ? (
                  <p className="text-sm text-[#716D7D]">
                    You haven’t blocked anyone.
                  </p>
                ) : (
                  <div className="rounded-2xl border border-[#E7E3F3] divide-y divide-[#F1EEF8]">
                    {blockedEntries.map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between p-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            initials={entry.initials}
                            color={entry.color}
                            photoUrl={entry.photoURL}
                            size="sm"
                            alt={entry.name}
                          />
                          <span className="text-sm font-semibold text-[#201C2B]">{entry.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUnblockPerson(entry.id)}
                          className="min-h-[38px] rounded-xl border border-[#DDD7EE] px-3 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#201C2B]">
                  Submitted reports ({reports.length})
                </h3>
                {reports.length === 0 ? (
                  <p className="text-sm text-[#716D7D]">
                    No reports submitted from this account.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {reports.map((rep) => (
                      <div key={rep.id} className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3.5 text-sm">
                        <p className="font-semibold text-[#201C2B]">
                          {rep.targetName} · {rep.reason}
                        </p>
                        <p className="mt-0.5 text-[#716D7D]">
                          Received {rep.createdAt} · Under review
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#EFEBF9] pt-5 space-y-3">
                <div className="flex items-center gap-2">
                  <LifeBuoy className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#201C2B]">Support &amp; Feedback</h3>
                </div>
                {!authUser?.emailVerified ? (
                  <p className="text-xs text-[#716D7D]">
                    Sign in with a verified account to send feedback, recovery requests, or support tickets.
                  </p>
                ) : (
                  <form
                    className="space-y-2.5 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanMsg = supportMessage.trim();
                      if (cleanMsg.length < 8) {
                        setSupportNotice({ tone: 'err', text: 'Please describe your request (at least 8 characters).' });
                        return;
                      }
                      setSupportBusy(true);
                      setSupportNotice(null);
                      try {
                        await submitSupportTicket({
                          userUid: authUser.uid,
                          userName: profile.displayName || authUser.displayName || 'Member',
                          userEmail: authUser.email || '',
                          category: supportCategory,
                          subject: supportSubject.trim() || `${supportCategory.replace('_', ' ')} request`,
                          message: cleanMsg,
                        });
                        setSupportSubject('');
                        setSupportMessage('');
                        setSupportNotice({ tone: 'ok', text: 'Ticket submitted. Our team will review it soon.' });
                      } catch {
                        setSupportNotice({ tone: 'err', text: 'Could not submit right now. Please try again.' });
                      } finally {
                        setSupportBusy(false);
                      }
                    }}
                  >
                    <select
                      aria-label="Support category"
                      value={supportCategory}
                      onChange={(e) => setSupportCategory(e.target.value as SupportCategory)}
                      className="min-h-[40px] w-full rounded-xl border border-[#DDD7EE] bg-white px-3 text-sm text-[#201C2B]"
                    >
                      <option value="feedback">Feedback &amp; suggestion</option>
                      <option value="support">Technical support</option>
                      <option value="account_recovery">Account recovery</option>
                      <option value="ban_appeal">Moderation appeal</option>
                      <option value="contact">Contact team</option>
                    </select>
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Short subject"
                      value={supportSubject}
                      onChange={(e) => setSupportSubject(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-[#DDD7EE] bg-white px-3 text-sm text-[#201C2B] placeholder:text-[#9A95A8]"
                    />
                    <textarea
                      rows={3}
                      maxLength={1200}
                      required
                      placeholder="Describe how we can help…"
                      value={supportMessage}
                      onChange={(e) => setSupportMessage(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD7EE] bg-white px-3 py-2 text-sm text-[#201C2B] placeholder:text-[#9A95A8]"
                    />
                    {supportNotice && (
                      <p
                        className={`text-xs font-medium ${
                          supportNotice.tone === 'ok' ? 'text-[#175B40]' : 'text-[#D93D43]'
                        }`}
                      >
                        {supportNotice.text}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={supportBusy}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {supportBusy ? 'Sending…' : 'Submit request'}
                    </button>
                  </form>
                )}
              </div>

              <div className="border-t border-[#EFEBF9] pt-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#D93D43]">Account & local data</h3>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[#F5C5C7] bg-[#FFF4F4] px-4 text-sm font-semibold text-[#D93D43] hover:bg-[#FFE6E7]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete account & reset app
                  </button>
                ) : (
                  <div className="rounded-2xl border border-[#F5C5C7] bg-[#FFF4F4] p-4 space-y-3">
                    <p className="text-sm text-[#9E262B]">
                      This clears your profile, chats, and progress on this device and returns you to onboarding.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onResetApp}
                        className="min-h-[42px] rounded-xl bg-[#D93D43] px-4 text-sm font-semibold text-white hover:bg-[#BF3036]"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[42px] rounded-xl border border-[#DDD7EE] bg-white px-4 text-sm font-semibold text-[#201C2B]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {cropRequest && (
        <ImageCropModal
          file={cropRequest.file}
          preset={cropRequest.preset}
          onCancel={() => setCropRequest(null)}
          onConfirm={handleConfirmCroppedImage}
        />
      )}
    </div>
  );
};

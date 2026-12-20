import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Calendar,
  Camera,
  Check,
  Cloud,
  Flame,
  ImagePlus,
  Lock,
  LogOut,
  MessageCircle,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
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
  fetchPushServerConfig,
  isCurrentDevicePushSubscribed,
  subscribeDeviceToWebPush,
  unsubscribeDeviceFromWebPush,
  type PushServerConfig,
} from '../services/pushService';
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
  reports: SafetyReport[];
  onClose: () => void;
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
  reports,
  onClose,
  onGoogleSignIn,
  onOpenAuthPage,
  onSignOut,
  onUpdateProfile,
  onUnblockPerson,
  onResetApp,
}) => {
  const [section, setSection] = useState<'profile' | 'privacy' | 'safety'>('profile');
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
  const [pushConfig, setPushConfig] = useState<PushServerConfig | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [ringtoneId, setRingtoneId] = useState<RingtoneId>(() => getSelectedRingtoneId());

  useEffect(() => {
    let active = true;
    void fetchPushServerConfig().then((cfg) => {
      if (active) setPushConfig(cfg);
    });
    void isCurrentDevicePushSubscribed().then((sub) => {
      if (active) setPushSubscribed(sub);
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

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

        <div className="flex gap-1 border-b border-[#EFEBF9] bg-[#F8F7FC] px-4 py-2">
          {[
            { id: 'profile' as const, label: 'Profile', Icon: UserRound },
            { id: 'privacy' as const, label: 'Privacy', Icon: Lock },
            { id: 'safety' as const, label: 'Safety Center', Icon: ShieldCheck },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-pressed={section === id}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                section === id ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E] hover:text-[#201C2B]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {section === 'profile' && (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
              <div className="rounded-2xl border border-[#E7E3F3] bg-white overflow-hidden">
                <div className="relative h-28 sm:h-32 w-full bg-gradient-to-r from-[#6C4CF1] via-[#8368F7] to-[#22C7B8]">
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
                      <div className="rounded-full border-4 border-white bg-white shadow-xs">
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
                        if (next && notifPermission === 'default') {
                          const perm = await requestCallNotificationPermission();
                          setNotifPermission(perm);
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
                        if (next && notifPermission === 'default') {
                          const perm = await requestCallNotificationPermission();
                          setNotifPermission(perm);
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
                                const res = await subscribeDeviceToWebPush(authUser.uid);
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
                    <div className="mt-2 rounded-xl border border-[#E7E3F3] bg-[#FAF9FE] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#201C2B]">
                          Closed-app Web Push (VAPID)
                        </span>
                        {pushConfig?.configured && authUser?.uid && authUser.emailVerified && notifPermission === 'granted' && (
                          <button
                            type="button"
                            disabled={pushBusy}
                            onClick={async () => {
                              setPushBusy(true);
                              if (pushSubscribed) {
                                await unsubscribeDeviceFromWebPush(authUser.uid);
                                setPushSubscribed(false);
                                setTestAlertStatus('Device push unregistered.');
                              } else {
                                const res = await subscribeDeviceToWebPush(authUser.uid);
                                setPushSubscribed(res.ok);
                                setTestAlertStatus(
                                  res.ok
                                    ? 'Closed-app push enabled on this device!'
                                    : 'Could not enable push on this browser.',
                                );
                              }
                              setPushBusy(false);
                              window.setTimeout(() => setTestAlertStatus(null), 3500);
                            }}
                            className="min-h-[30px] rounded-lg border border-[#DDD7EE] bg-white px-2.5 text-[11px] font-semibold text-[#4B3A99] hover:bg-[#F3F0FF] disabled:opacity-60"
                          >
                            {pushBusy
                              ? 'Syncing…'
                              : pushSubscribed
                                ? 'Disable on device'
                                : 'Activate on device'}
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#716D7D]">
                        {pushConfig === null
                          ? 'Checking server push configuration…'
                          : !pushConfig.configured
                            ? 'Backend push route (/api/push) is ready. Add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT in server secrets to wake completely closed apps.'
                            : !authUser?.emailVerified
                              ? 'Sign in with a verified account to register this device for closed-app call and message push alerts.'
                              : pushSubscribed
                                ? 'Active on this device. Incoming calls and messages will wake the app even when closed.'
                                : 'Server push is ready. Enable notifications above or tap Activate on device.'}
                      </p>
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

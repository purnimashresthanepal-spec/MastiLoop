import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, LogOut, ShieldCheck } from 'lucide-react';
import { OrbitLogo } from './OrbitLogo';
import { Avatar } from './Avatar';
import { ImageCropModal } from './ImageCropModal';
import {
  ASSETS,
  AVATAR_COLORS,
  COUNTRY_OPTIONS,
  INTEREST_OPTIONS,
  LANGUAGE_OPTIONS,
} from '../data/seedData';
import type {
  AuthAccountInfo,
  MessageRequestSetting,
  PrivacyLevel,
  TabId,
  UserProfile,
} from '../types';
import { getInitials, validateOnboardingBasics } from '../utils/appLogic';
import { checkUsernameAvailability } from '../services/authProfileService';
import {
  uploadCompressedImageToStorage,
  type ProcessedImageResult,
} from '../services/storageMediaService';
import { validateImageFileCandidate } from '../utils/mediaUploadLogic';
import {
  generateDefaultUsername,
  normalizeUsername,
  validateUsername,
} from '../utils/profileSyncLogic';

interface OnboardingViewProps {
  initialProfile: UserProfile;
  authUser: AuthAccountInfo | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  onGoogleSignIn: () => Promise<void>;
  onOpenAuthPage?: () => void;
  onSignOut: () => Promise<void>;
  onComplete: (profile: UserProfile, initialTab?: TabId) => void;
}

const TOTAL_STEPS = 6;

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  initialProfile,
  authUser,
  authReady,
  authBusy,
  authError,
  onGoogleSignIn,
  onOpenAuthPage,
  onSignOut,
  onComplete,
}) => {
  const [step, setStep] = useState(1);
  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [username, setUsername] = useState(
    initialProfile.username && initialProfile.username !== 'alex_orbit'
      ? initialProfile.username
      : 'alex_orbit',
  );
  const [usernameAvailability, setUsernameAvailability] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [ageConfirmed, setAgeConfirmed] = useState(initialProfile.ageConfirmed);
  const [guestModeSelected, setGuestModeSelected] = useState(false);
  const [country, setCountry] = useState(initialProfile.country);
  const [language, setLanguage] = useState(initialProfile.language);
  const [avatarColor, setAvatarColor] = useState(initialProfile.avatarColor);
  const [customPhotoURL, setCustomPhotoURL] = useState<string | undefined>(
    initialProfile.photoURL,
  );
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const onboardingFileRef = useRef<HTMLInputElement | null>(null);
  const [interests, setInterests] = useState<string[]>(initialProfile.interests);
  const [discoverableBy, setDiscoverableBy] = useState<PrivacyLevel>(
    initialProfile.privacy.discoverableBy,
  );
  const [messageRequests, setMessageRequests] = useState<MessageRequestSetting>(
    initialProfile.privacy.messageRequests,
  );
  const [callsAllowedFrom, setCallsAllowedFrom] = useState<PrivacyLevel>(
    initialProfile.privacy.callsAllowedFrom,
  );
  const [showActivityStatus, setShowActivityStatus] = useState(
    initialProfile.privacy.showActivityStatus,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (authUser?.displayName && displayName === 'Alex') {
      setDisplayName(authUser.displayName.slice(0, 28));
    }
    if (authUser && username === 'alex_orbit') {
      setUsername(
        initialProfile.username && initialProfile.username !== 'alex_orbit'
          ? initialProfile.username
          : generateDefaultUsername(authUser.displayName, authUser.uid),
      );
    }
  }, [authUser, displayName, initialProfile.username, username]);

  useEffect(() => {
    if (!authUser || step !== 3) {
      setUsernameAvailability('idle');
      return;
    }
    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameAvailability('idle');
      return;
    }
    setUsernameAvailability('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(validation.normalized, authUser.uid)
        .then((res) => {
          setUsernameAvailability(res.available ? 'available' : 'taken');
          if (!res.available && res.error) {
            setErrors((prev) => ({ ...prev, username: res.error! }));
          }
        })
        .catch(() => {
          setUsernameAvailability('idle');
        });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [authUser, step, username]);

  const toggleInterest = (item: string) => {
    setInterests((prev) => {
      if (prev.includes(item)) {
        return prev.filter((x) => x !== item);
      }
      if (prev.length >= 5) return prev;
      return [...prev, item];
    });
  };

  const buildProfile = (): UserProfile => {
    const validHandle = validateUsername(username);
    const resolvedHandle = validHandle.valid
      ? validHandle.normalized
      : normalizeUsername(username) || 'alex_orbit';

    return {
      ...initialProfile,
      uid: authUser?.uid ?? initialProfile.uid,
      username: resolvedHandle,
      photoURL: customPhotoURL ?? authUser?.photoURL ?? initialProfile.photoURL,
      displayName: displayName.trim() || 'Alex',
      avatarInitials: getInitials(displayName.trim() || 'Alex'),
      avatarColor,
      ageConfirmed,
      country,
      language,
      interests: interests.length >= 3 ? interests : ['Games', 'Travel', 'Music'],
      privacy: {
        discoverableBy,
        messageRequests,
        callsAllowedFrom,
        showActivityStatus,
      },
    };
  };

  const handleNext = () => {
    if (step === 2 && !ageConfirmed) {
      setErrors({ ageConfirmed: 'Please confirm you are 18 or older to join MastiLoop.' });
      return;
    }
    if (step === 3) {
      const check = validateOnboardingBasics({ displayName, ageConfirmed, country, language });
      const handleCheck = validateUsername(username);
      const nextErrors = { ...check.errors };
      if (!handleCheck.valid && handleCheck.error) {
        nextErrors.username = handleCheck.error;
      } else if (usernameAvailability === 'taken') {
        nextErrors.username = `@${handleCheck.normalized} is already taken.`;
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }
    }
    if (step === 4 && interests.length < 3) {
      setErrors({ interests: 'Pick at least 3 interests so we can suggest fun activities.' });
      return;
    }
    setErrors({});
    setStep((prev) => Math.min(TOTAL_STEPS, prev + 1));
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] flex flex-col">
      <header className="w-full border-b border-[#E7E3F3] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <OrbitLogo />
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-[#716D7D] tabular-nums">
              Step {step} of {TOTAL_STEPS}
            </span>
            {step === 1 && (
              <button
                type="button"
                onClick={() => onComplete(buildProfile())}
                className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-[#6C4CF1] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
              >
                Skip setup
              </button>
            )}
          </div>
        </div>
        <div className="h-1 w-full bg-[#EFEBF9]">
          <div
            className="h-full bg-[#6C4CF1] transition-all duration-300"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        {step === 1 && (
          <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-sm font-semibold text-[#6C4CF1]">
                Meet · Play · Laugh · Connect
              </p>
              <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-[#201C2B] sm:text-5xl">
                A world of good conversations and little adventures is waiting.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#716D7D]">
                MastiLoop is a friendly global social app for adults 18+ to meet people by shared interests, join cozy hangout rooms, chat with built-in translation, and break the ice together.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-6 py-3 text-[15px] font-semibold text-white hover:bg-[#5738DB] transition-colors"
                >
                  Get started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {!authUser && onOpenAuthPage && (
                  <button
                    type="button"
                    onClick={onOpenAuthPage}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-[14px] border border-[#6C4CF1] bg-[#F3F0FF] px-5 py-3 text-[15px] font-semibold text-[#6C4CF1] hover:bg-[#E8E2FF] transition-colors"
                  >
                    Log in with ID & password
                  </button>
                )}
                {!authUser && (
                  <button
                    type="button"
                    onClick={() => {
                      void onGoogleSignIn().then(() => setStep(2));
                    }}
                    disabled={authBusy}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-[14px] border border-[#DDD7EE] bg-white px-5 py-3 text-[15px] font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60 transition-colors"
                  >
                    {authBusy ? 'Signing in…' : 'Continue with Google'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onComplete(buildProfile(), 'explore')}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[14px] border border-[#DDD7EE] bg-white px-5 py-3 text-[15px] font-semibold text-[#201C2B] hover:bg-[#F3F0FF] transition-colors"
                >
                  Explore communities
                </button>
              </div>
              {authUser && (
                <p className="text-sm font-medium text-[#175B40]">
                  Signed in as {authUser.displayName || authUser.email} · Synced to Firebase
                </p>
              )}
              <p className="text-sm text-[#716D7D]">
                Adults 18+ · Privacy controls built in · No camera or mic needed to browse
              </p>
            </div>
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-[22px] border border-[#E7E3F3] bg-[#F3F0FF] shadow-sm">
                <img
                  src={ASSETS.heroDailyChallenge}
                  alt="Diverse smiling friends connected by a purple orbit around a globe playing trivia cards"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        {step > 1 && (
          <div className="mx-auto w-full max-w-2xl rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xs sm:p-8">
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
                    Create your space
                  </h1>
                  <p className="mt-1.5 text-[15px] text-[#716D7D]">
                    Choose how you’d like to sign in. You stay in control of what others see.
                  </p>
                </div>

                {authUser ? (
                  <div className="rounded-2xl border border-[#2BAE7B] bg-[#F1FBF6] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {authUser.photoURL ? (
                        <img
                          src={authUser.photoURL}
                          alt={authUser.displayName || 'Google user'}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2BAE7B] text-sm font-semibold text-white">
                          {getInitials(authUser.displayName || 'ML')}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#175B40]">
                          Signed in as {authUser.displayName || 'Google Member'}
                        </p>
                        <p className="truncate text-xs text-[#276B4F]">
                          {authUser.email} · Saved to Cloud Firestore
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      disabled={authBusy}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBEEDA] bg-white px-3 text-xs font-semibold text-[#175B40] hover:bg-[#F8F7FC]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Switch account
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {onOpenAuthPage && (
                      <button
                        type="button"
                        onClick={onOpenAuthPage}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-[#6C4CF1] px-5 py-3 text-[15px] font-semibold text-white hover:bg-[#5738DB] transition-colors"
                      >
                        Log in or Sign up with Email & Password
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setGuestModeSelected(false);
                        void onGoogleSignIn();
                      }}
                      disabled={authBusy}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-[14px] border border-[#6C4CF1] bg-[#F3F0FF] px-5 py-3 text-[15px] font-semibold text-[#6C4CF1] hover:bg-[#E8E2FF] disabled:opacity-60 transition-colors"
                    >
                      <span>{authBusy ? 'Signing in with Google…' : 'Continue with Google'}</span>
                    </button>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#716D7D]">
                      <span>Sign in with Google to save your profile & streak in the cloud.</span>
                      <button
                        type="button"
                        onClick={() => setGuestModeSelected(true)}
                        className={`font-semibold underline underline-offset-2 whitespace-nowrap ${
                          guestModeSelected ? 'text-[#6C4CF1]' : 'text-[#524E5E] hover:text-[#201C2B]'
                        }`}
                      >
                        {guestModeSelected ? 'Local preview selected' : 'Try local preview'}
                      </button>
                    </div>
                  </div>
                )}

                {authError && (
                  <p className="text-sm font-medium text-[#D93D43]" role="alert">
                    {authError}
                  </p>
                )}

                <label
                  className={`flex min-h-[56px] cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                    ageConfirmed
                      ? 'border-[#2BAE7B] bg-[#F1FBF6]'
                      : errors.ageConfirmed
                        ? 'border-[#D93D43] bg-[#FFF5F5]'
                        : 'border-[#E7E3F3] bg-[#F8F7FC]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    onChange={(e) => {
                      setAgeConfirmed(e.target.checked);
                      setErrors((prev) => ({ ...prev, ageConfirmed: '' }));
                    }}
                    className="mt-1 h-5 w-5 rounded accent-[#6C4CF1]"
                  />
                  <span className="text-[15px] leading-snug text-[#201C2B]">
                    <span className="font-semibold block">I confirm I am 18 years or older</span>
                    <span className="text-sm text-[#716D7D]">
                      MastiLoop’s initial release is exclusively for adults to keep conversations safe.
                    </span>
                  </span>
                </label>
                {errors.ageConfirmed && (
                  <p className="text-sm font-medium text-[#D93D43]" role="alert">
                    {errors.ageConfirmed}
                  </p>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
                    A few quick basics
                  </h1>
                  <p className="mt-1.5 text-[15px] text-[#716D7D]">
                    We never share your exact location — just a broad country or region if you choose.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <Avatar
                    initials={getInitials(displayName || 'Alex')}
                    color={avatarColor}
                    photoUrl={customPhotoURL ?? authUser?.photoURL ?? undefined}
                    size="xl"
                    shape="circle"
                    alt={displayName || 'Profile'}
                  />
                  <div className="flex-1 space-y-2.5 min-w-[200px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onboardingFileRef.current?.click()}
                        disabled={photoUploading}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                        {photoUploading ? 'Uploading…' : 'Upload custom photo'}
                      </button>
                      {customPhotoURL && (
                        <button
                          type="button"
                          onClick={() => setCustomPhotoURL('')}
                          className="min-h-[38px] rounded-xl px-2.5 text-xs font-semibold text-[#D93D43] hover:bg-[#FFF4F4]"
                        >
                          Remove
                        </button>
                      )}
                      <input
                        ref={onboardingFileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onClick={(e) => {
                          e.currentTarget.value = '';
                        }}
                        onChange={(e) => {
                          const input = e.currentTarget;
                          const f = input.files?.[0];
                          if (!f) return;
                          const check = validateImageFileCandidate(f);
                          if (!check.valid) {
                            input.value = '';
                            setErrors((prev) => ({
                              ...prev,
                              photo: check.error || 'Choose a JPG, PNG, or WebP photo.',
                            }));
                            return;
                          }
                          setErrors((prev) => ({ ...prev, photo: '' }));
                          setCropFile(f);
                        }}
                        className="hidden"
                        aria-label="Upload onboarding profile photo"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setAvatarColor(c)}
                          aria-label={`Select avatar color ${c}`}
                          className={`h-9 w-9 rounded-xl transition-transform ${
                            avatarColor === c ? 'ring-2 ring-[#201C2B] ring-offset-2 scale-105' : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    {errors.photo && (
                      <p className="text-xs font-medium text-[#D93D43]" role="alert">
                        {errors.photo}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="onboard-name" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                      Display name
                    </label>
                    <input
                      id="onboard-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        setErrors((prev) => ({ ...prev, displayName: '' }));
                      }}
                      placeholder="e.g. Alex"
                      className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                    />
                    {errors.displayName && (
                      <p className="mt-1.5 text-sm font-medium text-[#D93D43]" role="alert">
                        {errors.displayName}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="onboard-username" className="block text-sm font-semibold text-[#201C2B]">
                        Username
                      </label>
                      {authUser && usernameAvailability === 'checking' && (
                        <span className="text-xs text-[#716D7D]">Checking…</span>
                      )}
                      {authUser && usernameAvailability === 'available' && !errors.username && (
                        <span className="text-xs font-semibold text-[#175B40]">Available</span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-[#716D7D]">
                        @
                      </span>
                      <input
                        id="onboard-username"
                        type="text"
                        value={username}
                        onChange={(e) => {
                          const next = e.target.value.toLowerCase().replace(/^@+/, '');
                          setUsername(next);
                          setErrors((prev) => ({ ...prev, username: '' }));
                        }}
                        placeholder="maya_nepal"
                        className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] pl-8 pr-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <p className="mt-1 text-xs text-[#716D7D]">
                      3–24 lowercase letters, numbers, or underscores. Used so friends can find you.
                    </p>
                    {errors.username && (
                      <p className="mt-1 text-sm font-medium text-[#D93D43]" role="alert">
                        {errors.username}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onboard-country" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                        Country or region (broad)
                      </label>
                      <select
                        id="onboard-country"
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                      >
                        {COUNTRY_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="onboard-lang" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
                        Main language
                      </label>
                      <select
                        id="onboard-lang"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className="min-h-[48px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                      >
                        {LANGUAGE_OPTIONS.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
                    Pick a few things you enjoy
                  </h1>
                  <p className="mt-1.5 text-[15px] text-[#716D7D]">
                    Choose 3 to 5 interests. We’ll find activities and rooms that feel like you.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {INTEREST_OPTIONS.map((item) => {
                    const selected = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          toggleInterest(item);
                          setErrors((prev) => ({ ...prev, interests: '' }));
                        }}
                        aria-pressed={selected}
                        className={`flex min-h-[48px] items-center justify-between rounded-[14px] border px-4 py-2.5 text-sm font-semibold transition-colors ${
                          selected
                            ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                            : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
                        }`}
                      >
                        <span>{item}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <p className="text-sm text-[#716D7D] tabular-nums">
                  {interests.length} of 5 selected
                </p>
                {errors.interests && (
                  <p className="text-sm font-medium text-[#D93D43]" role="alert">
                    {errors.interests}
                  </p>
                )}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F1FBF6] text-[#2BAE7B]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h1 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
                      You’re in control
                    </h1>
                    <p className="mt-1 text-[15px] text-[#716D7D]">
                      Choose who can message or call you anytime. We only ask for microphone or camera access when you join a call.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#E7E3F3] p-4">
                    <label htmlFor="privacy-find" className="block text-sm font-semibold text-[#201C2B]">
                      Who can discover my profile?
                    </label>
                    <select
                      id="privacy-find"
                      value={discoverableBy}
                      onChange={(e) => setDiscoverableBy(e.target.value as PrivacyLevel)}
                      className="mt-2 min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                    >
                      <option value="everyone">Everyone on MastiLoop (broad region only)</option>
                      <option value="friends">Friends only</option>
                      <option value="nobody">Hidden from Explore</option>
                    </select>
                  </div>

                  <div className="rounded-2xl border border-[#E7E3F3] p-4">
                    <label htmlFor="privacy-msg" className="block text-sm font-semibold text-[#201C2B]">
                      Messages from new people
                    </label>
                    <select
                      id="privacy-msg"
                      value={messageRequests}
                      onChange={(e) => setMessageRequests(e.target.value as MessageRequestSetting)}
                      className="mt-2 min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                    >
                      <option value="requests">Send to Message Requests first (Recommended)</option>
                      <option value="friends">Only allow friends to message me</option>
                    </select>
                  </div>

                  <div className="rounded-2xl border border-[#E7E3F3] p-4">
                    <label htmlFor="privacy-calls" className="block text-sm font-semibold text-[#201C2B]">
                      Who can start voice or video calls?
                    </label>
                    <select
                      id="privacy-calls"
                      value={callsAllowedFrom}
                      onChange={(e) => setCallsAllowedFrom(e.target.value as PrivacyLevel)}
                      className="mt-2 min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                    >
                      <option value="friends">Friends only (Recommended)</option>
                      <option value="nobody">Nobody right now</option>
                    </select>
                  </div>

                  <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E7E3F3] p-4">
                    <div>
                      <span className="block text-sm font-semibold text-[#201C2B]">Show activity status</span>
                      <span className="block text-sm text-[#716D7D]">Let friends know when you’re playing a game.</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showActivityStatus}
                      onChange={(e) => setShowActivityStatus(e.target.checked)}
                      className="h-5 w-5 accent-[#6C4CF1]"
                    />
                  </label>
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-6 text-center">
                <div className="overflow-hidden rounded-2xl border border-[#E7E3F3] bg-[#F3F0FF]">
                  <img
                    src={ASSETS.roomHangoutBanner}
                    alt="Cozy tea mugs, headphones, and gentle purple sound waves"
                    referrerPolicy="no-referrer"
                    className="mx-auto aspect-[16/9] w-full object-cover"
                  />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
                    Welcome, {displayName.trim() || 'friend'}!
                  </h1>
                  <p className="mx-auto max-w-md text-[15px] text-[#716D7D]">
                    Your space is ready. Check in with today’s community prompt, browse people who share your interests, or drop into a calm room.
                  </p>
                </div>
                <div className="flex flex-col justify-center gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onComplete(buildProfile(), 'home')}
                    className="min-h-[48px] rounded-[14px] bg-[#6C4CF1] px-6 py-3 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
                  >
                    Open MastiLoop
                  </button>
                  <button
                    type="button"
                    onClick={() => onComplete(buildProfile(), 'explore')}
                    className="min-h-[48px] rounded-[14px] border border-[#DDD7EE] bg-white px-6 py-3 text-[15px] font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                  >
                    Browse communities
                  </button>
                </div>
              </div>
            )}

            {step < 6 && (
              <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#EFEBF9] pt-5">
                <button
                  type="button"
                  onClick={() => {
                    setErrors({});
                    setStep((prev) => Math.max(1, prev - 1));
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] px-4 py-2 text-sm font-semibold text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>
      {cropFile && (
        <ImageCropModal
          file={cropFile}
          preset="avatar"
          onCancel={() => setCropFile(null)}
          onConfirm={async (result: ProcessedImageResult) => {
            setCropFile(null);
            if (authUser?.emailVerified) {
              setPhotoUploading(true);
              try {
                const uploaded = await uploadCompressedImageToStorage({
                  blob: result.blob,
                  folder: 'avatars',
                  uid: authUser.uid,
                  docId: `avatar_${Date.now()}`,
                });
                setCustomPhotoURL(uploaded.downloadUrl);
              } catch (error) {
                setErrors((prev) => ({
                  ...prev,
                  photo:
                    error instanceof Error
                      ? error.message
                      : 'Unable to upload photo right now.',
                }));
              } finally {
                setPhotoUploading(false);
              }
            } else {
              setCustomPhotoURL(result.previewDataUrl);
            }
          }}
        />
      )}
    </div>
  );
};

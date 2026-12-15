import React, { useState } from 'react';
import {
  Award,
  Check,
  Cloud,
  Flame,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { COUNTRY_OPTIONS, INTEREST_OPTIONS, LANGUAGE_OPTIONS } from '../data/seedData';
import type {
  AuthAccountInfo,
  MessageRequestSetting,
  Person,
  PrivacyLevel,
  SafetyReport,
  UserProfile,
} from '../types';
import { getInitials, getStreakSnapshot } from '../utils/appLogic';
import {
  isSoundEffectsEnabled,
  playTapSound,
  setSoundEffectsEnabled,
} from '../utils/soundEffects';
import { Avatar } from './Avatar';

interface ProfileSafetyDrawerProps {
  profile: UserProfile;
  authUser: AuthAccountInfo | null;
  authReady: boolean;
  authBusy: boolean;
  people: Person[];
  blockedIds: string[];
  reports: SafetyReport[];
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (next: UserProfile) => void;
  onUnblockPerson: (personId: string) => void;
  onResetApp: () => void;
}

export const ProfileSafetyDrawer: React.FC<ProfileSafetyDrawerProps> = ({
  profile,
  authUser,
  authReady,
  authBusy,
  people,
  blockedIds,
  reports,
  onClose,
  onGoogleSignIn,
  onSignOut,
  onUpdateProfile,
  onUnblockPerson,
  onResetApp,
}) => {
  const [section, setSection] = useState<'profile' | 'privacy' | 'safety'>('profile');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [country, setCountry] = useState(profile.country);
  const [language, setLanguage] = useState(profile.language);
  const [interests, setInterests] = useState(profile.interests);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isSoundEffectsEnabled());

  const blockedPeople = people.filter((p) => blockedIds.includes(p.id));
  const streak = getStreakSnapshot(profile.streak);

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 5 ? [...prev, item] : prev,
    );
  };

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = displayName.trim() || profile.displayName;
    onUpdateProfile({
      ...profile,
      displayName: cleaned,
      avatarInitials: getInitials(cleaned),
      bio: bio.trim(),
      country,
      language,
      interests: interests.length > 0 ? interests : ['Games'],
    });
  };

  const updatePrivacy = (patch: Partial<UserProfile['privacy']>) => {
    onUpdateProfile({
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
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#EFEBF9] px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              initials={profile.avatarInitials}
              color={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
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
                {profile.country} · {profile.language}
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
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#201C2B]">
                      <Cloud
                        className={`h-4 w-4 shrink-0 ${authUser ? 'text-[#2BAE7B]' : 'text-[#6C4CF1]'}`}
                        aria-hidden="true"
                      />
                      {authUser ? 'Google account synced' : 'Local preview account'}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#716D7D] break-words">
                      {authUser
                        ? `${authUser.email || authUser.uid} · Online`
                        : 'Sign in with Google to save your profile across devices.'}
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
                      Sign out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onGoogleSignIn()}
                      disabled={!authReady || authBusy}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                    >
                      {authBusy ? 'Connecting…' : 'Sign in with Google'}
                    </button>
                  )}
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

              <button
                type="submit"
                className="min-h-[46px] w-full rounded-[14px] bg-[#6C4CF1] px-5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
              >
                Save profile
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

              <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E7E3F3] p-4">
                <div>
                  <span className="block text-sm font-semibold text-[#201C2B]">
                    Sound effects
                  </span>
                  <span className="block text-sm text-[#716D7D]">
                    Subtle chimes for button taps, quiz answers, and confetti.
                  </span>
                </div>
                <input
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
              </label>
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
                  Blocked users ({blockedPeople.length})
                </h3>
                {blockedPeople.length === 0 ? (
                  <p className="text-sm text-[#716D7D]">
                    You haven’t blocked anyone.
                  </p>
                ) : (
                  <div className="rounded-2xl border border-[#E7E3F3] divide-y divide-[#F1EEF8]">
                    {blockedPeople.map((person) => (
                      <div key={person.id} className="flex items-center justify-between p-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar initials={person.initials} color={person.avatarColor} size="sm" alt={person.name} />
                          <span className="text-sm font-semibold text-[#201C2B]">{person.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUnblockPerson(person.id)}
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

              {/* Destructive account control clearly separated */}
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
    </div>
  );
};

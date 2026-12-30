import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Ban,
  Check,
  Film,
  Flame,
  Gamepad2,
  Globe,
  Grid3x3,
  Heart,
  Languages,
  Loader2,
  MapPin,
  MessageCircle,
  MoreVertical,
  Phone,
  Play,
  ShieldAlert,
  UserCheck,
  UserPlus,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import type { CallMode } from '../../hooks/useCallSession';
import type {
  Conversation,
  FriendRequestItem,
  ImageStatus,
  Person,
  SocialPost,
  StatusGroup,
} from '../../types';
import { fetchUserProfile } from '../../services/authProfileService';
import { fetchAuthorPostsFromFirestore } from '../../services/socialService';
import {
  extractThumbnailFromCaption,
  formatRelativeTime,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  isStatusExpired,
  isVideoPostMedia,
} from '../../utils/socialFeedLogic';
import { getRelationshipStatus } from '../../utils/discoveryLogic';
import { clampCoverPositionY } from '../../utils/mediaUploadLogic';
import { Avatar } from '../Avatar';
import { StoryViewerModal } from './StoryViewerModal';

interface FriendProfileModalProps {
  person: Person | null;
  conversation: Conversation | null;
  selfUid?: string;
  isLiveMode?: boolean;
  knownPosts: SocialPost[];
  knownStatuses: ImageStatus[];
  incomingRequests: FriendRequestItem[];
  outgoingRequestUids: string[];
  friendUids: string[];
  blockedIds: string[];
  canCallVoice?: boolean;
  canCallVideo?: boolean;
  callDisabledReason?: string;
  onClose: () => void;
  onMessage: () => void;
  onRequestCall?: (mode: CallMode) => void;
  onSendFriendRequest?: (personId: string) => void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onBlock: (personId: string, personName: string) => void;
  onReport: (personId: string, personName: string) => void;
  onOpenSharedLink?: (target: { postId: string; isReel: boolean }) => void;
}

interface RemoteProfileSummary {
  displayName?: string;
  username?: string;
  bio?: string;
  country?: string;
  language?: string;
  interests?: string[];
  photoURL?: string;
  coverPhotoURL?: string;
  coverPositionY?: number;
  isOnline?: boolean;
  friendsCount?: number;
  postsCount?: number;
  badges?: string[];
  gamesPlayed?: number;
  streakCurrent?: number;
  createdAtMs?: number;
}

function toMillisSafe(value: unknown): number | undefined {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
}

function formatJoinMonth(ms?: number): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  try {
    return new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  } catch {
    return null;
  }
}

export const FriendProfileModal: React.FC<FriendProfileModalProps> = ({
  person,
  conversation,
  selfUid,
  isLiveMode = false,
  knownPosts,
  knownStatuses,
  incomingRequests,
  outgoingRequestUids,
  friendUids,
  blockedIds,
  canCallVoice = true,
  canCallVideo = true,
  callDisabledReason,
  onClose,
  onMessage,
  onRequestCall,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onCancelFriendRequest,
  onBlock,
  onReport,
  onOpenSharedLink,
}) => {
  const targetUid = person?.uid ?? person?.id ?? conversation?.personId ?? '';
  const [activeTab, setActiveTab] = useState<'posts' | 'reels' | 'about'>('posts');
  const [remoteProfile, setRemoteProfile] = useState<RemoteProfileSummary | null>(null);
  const [fetchedPosts, setFetchedPosts] = useState<SocialPost[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [showStoryViewer, setShowStoryViewer] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [coverLightboxOpen, setCoverLightboxOpen] = useState(false);

  const isFriend = useMemo(
    () =>
      Boolean(targetUid) &&
      (friendUids.includes(targetUid) || Boolean(person?.isFriend)),
    [friendUids, person?.isFriend, targetUid],
  );

  const relationship = useMemo(() => {
    const incomingSet = new Set(incomingRequests.map((r) => r.fromUid));
    const outgoingSet = new Set(outgoingRequestUids);
    const friendsSet = new Set(friendUids);
    if (person?.isFriend && targetUid) friendsSet.add(targetUid);
    return getRelationshipStatus(
      {
        id: person?.id ?? targetUid,
        uid: person?.uid ?? targetUid,
        isFriend: Boolean(person?.isFriend),
        friendRequestSent: person?.friendRequestSent,
      },
      incomingSet,
      outgoingSet,
      friendsSet,
    );
  }, [friendUids, incomingRequests, outgoingRequestUids, person?.isFriend, targetUid]);

  const incomingRequestObj = useMemo(
    () => incomingRequests.find((r) => r.fromUid === targetUid) ?? null,
    [incomingRequests, targetUid],
  );

  const isBlocked = blockedIds.includes(targetUid);

  // Load real Firestore public profile & author posts when live mode is active
  useEffect(() => {
    let active = true;
    setRemoteProfile(null);
    setFetchedPosts(null);
    if (!isLiveMode || !targetUid) return;

    setLoadingRemote(true);
    const includeFriendsOnly = isFriend || (Boolean(selfUid) && selfUid === targetUid);

    void Promise.allSettled([
      fetchUserProfile(targetUid),
      fetchAuthorPostsFromFirestore({ authorUid: targetUid, includeFriendsOnly }),
    ])
      .then(([profileRes, postsRes]) => {
        if (!active) return;
        if (profileRes.status === 'fulfilled' && profileRes.value) {
          const d = profileRes.value as Record<string, unknown>;
          setRemoteProfile({
            displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
            username: typeof d.username === 'string' ? d.username : undefined,
            bio: typeof d.bio === 'string' ? d.bio : undefined,
            country: typeof d.country === 'string' ? d.country : undefined,
            language: typeof d.language === 'string' ? d.language : undefined,
            interests: Array.isArray(d.interests)
              ? d.interests.filter((x): x is string => typeof x === 'string')
              : undefined,
            photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
            coverPhotoURL: typeof d.coverPhotoURL === 'string' && d.coverPhotoURL ? d.coverPhotoURL : undefined,
            coverPositionY: typeof d.coverPositionY === 'number' ? clampCoverPositionY(d.coverPositionY) : 50,
            isOnline: typeof d.isOnline === 'boolean' ? d.isOnline : undefined,
            friendsCount: typeof d.friendsCount === 'number' ? Math.max(0, d.friendsCount) : undefined,
            postsCount: typeof d.postsCount === 'number' ? Math.max(0, d.postsCount) : undefined,
            badges: Array.isArray(d.badges)
              ? d.badges.filter((x): x is string => typeof x === 'string')
              : undefined,
            gamesPlayed: typeof d.gamesPlayed === 'number' ? Math.max(0, d.gamesPlayed) : undefined,
            streakCurrent: typeof d.streakCurrent === 'number' ? Math.max(0, d.streakCurrent) : undefined,
            createdAtMs: toMillisSafe(d.createdAt),
          });
          setCoverFailed(false);
        }
        if (postsRes.status === 'fulfilled') {
          setFetchedPosts(postsRes.value);
        }
      })
      .finally(() => {
        if (active) setLoadingRemote(false);
      });

    return () => {
      active = false;
    };
  }, [isFriend, isLiveMode, selfUid, targetUid]);

  // Escape closes inner layers first, then profile modal
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (showStoryViewer) {
        setShowStoryViewer(false);
      } else if (coverLightboxOpen) {
        setCoverLightboxOpen(false);
      } else if (selectedPost) {
        setSelectedPost(null);
      } else if (showMoreMenu) {
        setShowMoreMenu(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [coverLightboxOpen, onClose, selectedPost, showMoreMenu, showStoryViewer]);

  const displayName =
    remoteProfile?.displayName || person?.name || conversation?.personName || 'Member';
  const username = remoteProfile?.username || person?.username || '';
  const photoURL = remoteProfile?.photoURL || person?.photoURL || conversation?.personPhotoURL;
  const initials = person?.initials || conversation?.personInitials || 'ML';
  const avatarColor = person?.avatarColor || conversation?.avatarColor || '#6C4CF1';
  const bio = remoteProfile?.bio || person?.intro || '';
  const country = remoteProfile?.country || person?.country || person?.regionLabel || conversation?.regionLabel || '';
  const language = remoteProfile?.language || person?.language || conversation?.language || '';
  const interests =
    remoteProfile?.interests && remoteProfile.interests.length > 0
      ? remoteProfile.interests
      : person?.interests ?? [];
  const badges = remoteProfile?.badges ?? [];
  const isOnline = Boolean(remoteProfile?.isOnline ?? person?.isOnline);
  const joinLabel = formatJoinMonth(remoteProfile?.createdAtMs);

  // Merge already-known posts with freshly fetched Firestore posts (real data only)
  const mergedPosts = useMemo(() => {
    const byId = new Map<string, SocialPost>();
    for (const p of knownPosts) {
      if (p.authorUid === targetUid) byId.set(p.id, p);
    }
    if (fetchedPosts) {
      for (const p of fetchedPosts) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [fetchedPosts, knownPosts, targetUid]);

  const reelPosts = useMemo(
    () => mergedPosts.filter((p) => isVideoPostMedia(p.imageUrl, p.storagePath)),
    [mergedPosts],
  );

  const visibleGridPosts = activeTab === 'reels' ? reelPosts : mergedPosts;

  // Active 24h stories for this friend (real data only)
  const activeStories = useMemo(() => {
    const nowMs = Date.now();
    return knownStatuses
      .filter((st) => st.authorUid === targetUid && !isStatusExpired(st.expiresAtMs, nowMs))
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [knownStatuses, targetUid]);

  const storyGroup: StatusGroup | null = useMemo(() => {
    if (activeStories.length === 0) return null;
    const latest = activeStories[activeStories.length - 1];
    return {
      authorUid: targetUid,
      authorName: displayName,
      authorInitials: initials,
      avatarColor,
      authorPhotoURL: photoURL,
      statuses: activeStories,
      hasUnviewed: true,
      latestCreatedAtMs: latest.createdAtMs,
    };
  }, [activeStories, avatarColor, displayName, initials, photoURL, targetUid]);

  const displayedPostsCount = Math.max(mergedPosts.length, remoteProfile?.postsCount ?? 0);
  const displayedFriendsCount = remoteProfile?.friendsCount ?? (isFriend ? 1 : 0);
  const displayedGamesCount = remoteProfile?.gamesPlayed ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} profile`}
      data-testid="friend-profile-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col overflow-hidden bg-white text-[#201C2B] sm:h-auto sm:max-h-[90dvh] sm:rounded-3xl sm:border sm:border-[#E7E3F3] sm:shadow-2xl">
        {/* Top bar — Instagram style */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#EFEBF9] px-2 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-3 sm:pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chat"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="truncate font-display text-base font-bold text-[#201C2B]">
              {username || displayName}
            </span>
          </div>

          <div className="relative flex shrink-0 items-center gap-1">
            {onRequestCall && !isBlocked && (
              <button
                type="button"
                disabled={!canCallVoice}
                title={callDisabledReason || `Voice call ${displayName}`}
                aria-label={`Voice call ${displayName}`}
                onClick={() => onRequestCall('voice')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-40"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              aria-label={`More options for ${displayName}`}
              aria-expanded={showMoreMenu}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              <MoreVertical className="h-5 w-5" aria-hidden="true" />
            </button>
            {showMoreMenu && (
              <div
                role="menu"
                className="game-pop-in absolute right-0 top-11 z-30 w-44 rounded-2xl border border-[#E7E3F3] bg-white p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onReport(targetUid, displayName);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                >
                  <ShieldAlert className="h-4 w-4 text-[#716D7D]" aria-hidden="true" />
                  Report
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onBlock(targetUid, displayName);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#D93D43] hover:bg-[#FFF0F0]"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  Block
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
          {/* YouTube-style wide rounded cover banner */}
          <div className="px-3 pt-3">
            {remoteProfile?.coverPhotoURL && !coverFailed ? (
              <button
                type="button"
                onClick={() => setCoverLightboxOpen(true)}
                aria-label={`View ${displayName}'s cover banner`}
                data-testid="friend-profile-cover"
                className="relative block aspect-[16/5] min-h-[112px] max-h-[168px] w-full overflow-hidden rounded-2xl bg-[#F3F0FF] shadow-xs"
              >
                <img
                  src={remoteProfile.coverPhotoURL}
                  alt={`${displayName}'s cover banner`}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  style={{ objectPosition: `50% ${remoteProfile.coverPositionY ?? 50}%` }}
                  className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                />
              </button>
            ) : (
              <div
                aria-hidden="true"
                data-testid="friend-profile-cover-fallback"
                className="relative aspect-[16/5] min-h-[104px] max-h-[152px] w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#6C4CF1] via-[#8368F7] to-[#22C7B8]"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.22),transparent_55%),radial-gradient(circle_at_85%_80%,rgba(255,255,255,0.18),transparent_45%)]" />
              </div>
            )}
          </div>

          <div className="px-4">
            {/* Avatar (overlapping banner bottom-left) + Name + Handle + 3-column Stats */}
            <div className="flex items-start gap-4">
              <button
                type="button"
                disabled={!storyGroup}
                onClick={() => {
                  if (storyGroup) setShowStoryViewer(true);
                }}
                aria-label={storyGroup ? `View ${displayName}'s story` : displayName}
                className={`relative -mt-11 ml-0.5 flex shrink-0 items-center justify-center rounded-full p-[3px] shadow-md transition-transform ${
                  storyGroup
                    ? 'bg-gradient-to-tr from-[#6C4CF1] via-[#8368F7] to-[#22C7B8] hover:scale-[1.02]'
                    : 'bg-white'
                }`}
              >
                <span className="flex items-center justify-center rounded-full bg-white p-[3px]">
                  <Avatar
                    initials={initials}
                    color={avatarColor}
                    photoUrl={photoURL}
                    size="xl"
                    shape="circle"
                    alt={displayName}
                    className="!h-[72px] !w-[72px] !text-xl"
                  />
                </span>
                {isOnline && (
                  <span
                    aria-label="Online"
                    className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white bg-[#2BAE7B]"
                  />
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-2 pt-2.5">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-bold leading-tight text-[#201C2B]">
                    {displayName}
                  </h2>
                  {username && (
                    <p className="truncate text-xs font-medium text-[#716D7D]">@{username}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
                  <div>
                    <p className="text-base font-bold leading-tight text-[#201C2B] tabular-nums">
                      {displayedPostsCount}
                    </p>
                    <p className="text-[11px] font-medium text-[#716D7D]">posts</p>
                  </div>
                  <div>
                    <p className="text-base font-bold leading-tight text-[#201C2B] tabular-nums">
                      {displayedFriendsCount}
                    </p>
                    <p className="text-[11px] font-medium text-[#716D7D]">friends</p>
                  </div>
                  <div>
                    <p className="text-base font-bold leading-tight text-[#201C2B] tabular-nums">
                      {displayedGamesCount}
                    </p>
                    <p className="text-[11px] font-medium text-[#716D7D]">games</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bio & Metadata */}
            <div className="mt-3.5 space-y-1.5">
              {bio && (
                <p className="whitespace-pre-line text-sm leading-snug text-[#201C2B]">{bio}</p>
              )}
              {(country || language) && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#716D7D]">
                  {country && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                      {country}
                    </span>
                  )}
                  {language && (
                    <span className="inline-flex items-center gap-1">
                      <Languages className="h-3.5 w-3.5 text-[#22C7B8]" aria-hidden="true" />
                      {language}
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Action Buttons Row (Following/Friend | Message | Video Call) */}
            <div className="mt-4 flex items-center gap-2">
              {relationship === 'friend' ? (
                <div className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EFEBF9] px-3 text-sm font-semibold text-[#201C2B]">
                  <UserCheck className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                  Friends
                </div>
              ) : relationship === 'incoming_pending' && incomingRequestObj && onAcceptFriendRequest ? (
                <button
                  type="button"
                  onClick={() => onAcceptFriendRequest(incomingRequestObj)}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6C4CF1] px-3 text-sm font-semibold text-white hover:bg-[#5738DB]"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Accept
                </button>
              ) : relationship === 'outgoing_pending' ? (
                <button
                  type="button"
                  disabled={!onCancelFriendRequest}
                  onClick={() => onCancelFriendRequest?.(targetUid)}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3 text-sm font-semibold text-[#524E5E] hover:bg-[#F3F0FF]"
                >
                  Requested
                </button>
              ) : onSendFriendRequest && !isBlocked ? (
                <button
                  type="button"
                  onClick={() => onSendFriendRequest(targetUid)}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6C4CF1] px-3 text-sm font-semibold text-white hover:bg-[#5738DB]"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Add friend
                </button>
              ) : null}

              <button
                type="button"
                onClick={onMessage}
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EFEBF9] px-3 text-sm font-semibold text-[#201C2B] hover:bg-[#E4DDF7]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Message
              </button>

              {onRequestCall && !isBlocked && (
                <button
                  type="button"
                  disabled={!canCallVideo}
                  title={callDisabledReason || `Video call ${displayName}`}
                  aria-label={`Video call ${displayName}`}
                  onClick={() => onRequestCall('video')}
                  className="inline-flex h-[38px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#EFEBF9] text-[#201C2B] hover:bg-[#E4DDF7] disabled:opacity-40"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Active Stories Strip (Instagram Highlights style — real 24h stories only) */}
            {activeStories.length > 0 && (
              <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
                {activeStories.map((st, idx) => {
                  const thumb = extractThumbnailFromCaption(st.caption).thumbnailUrl || st.imageUrl;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setShowStoryViewer(true)}
                      className="flex w-16 shrink-0 flex-col items-center gap-1.5"
                    >
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#6C4CF1] via-[#8368F7] to-[#22C7B8] p-[2px]">
                        <span className="flex h-full w-full items-center justify-center rounded-full bg-white p-[2px]">
                          {thumb?.trim() ? (
                            <img
                              src={thumb}
                              alt={st.caption || `Story ${idx + 1}`}
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : null}
                        </span>
                      </span>
                      <span className="w-full truncate text-center text-[11px] font-medium text-[#524E5E]">
                        {formatRelativeTime(st.createdAtMs)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Content Tabs Bar (Grid / Reels / About) */}
          <div
            role="tablist"
            aria-label="Profile content"
            className="mt-4 grid grid-cols-3 border-b border-t border-[#EFEBF9]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'posts'}
              aria-label="Posts grid"
              onClick={() => setActiveTab('posts')}
              className={`flex min-h-[44px] items-center justify-center border-b-2 transition-colors ${
                activeTab === 'posts'
                  ? 'border-[#6C4CF1] text-[#6C4CF1]'
                  : 'border-transparent text-[#8F899D] hover:text-[#201C2B]'
              }`}
            >
              <Grid3x3 className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'reels'}
              aria-label="Reels"
              onClick={() => setActiveTab('reels')}
              className={`flex min-h-[44px] items-center justify-center border-b-2 transition-colors ${
                activeTab === 'reels'
                  ? 'border-[#6C4CF1] text-[#6C4CF1]'
                  : 'border-transparent text-[#8F899D] hover:text-[#201C2B]'
              }`}
            >
              <Film className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'about'}
              aria-label="About"
              onClick={() => setActiveTab('about')}
              className={`flex min-h-[44px] items-center justify-center border-b-2 transition-colors ${
                activeTab === 'about'
                  ? 'border-[#6C4CF1] text-[#6C4CF1]'
                  : 'border-transparent text-[#8F899D] hover:text-[#201C2B]'
              }`}
            >
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'about' ? (
            <div className="space-y-4 p-4">
              {interests.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#716D7D]">
                    Interests
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {interests.map((item) => (
                      <span
                        key={item}
                        className="rounded-lg bg-[#F3F0FF] px-2.5 py-1 text-xs font-semibold text-[#5A4B9B]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {badges.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#716D7D]">
                    Badges
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {badges.map((badge) => (
                      <span
                        key={badge}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E7E3F3] bg-[#F8F7FC] px-2.5 py-1 text-xs font-semibold text-[#201C2B]"
                      >
                        <Award className="h-3.5 w-3.5 text-[#E99A36]" aria-hidden="true" />
                        {badge}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#EFEBF9] rounded-2xl border border-[#E7E3F3] bg-[#FAF9FE]">
                {country && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="inline-flex items-center gap-2 text-[#716D7D]">
                      <Globe className="h-4 w-4" aria-hidden="true" />
                      Location
                    </span>
                    <span className="font-semibold text-[#201C2B]">{country}</span>
                  </div>
                )}
                {language && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="inline-flex items-center gap-2 text-[#716D7D]">
                      <Languages className="h-4 w-4" aria-hidden="true" />
                      Language
                    </span>
                    <span className="font-semibold text-[#201C2B]">{language}</span>
                  </div>
                )}
                {remoteProfile?.streakCurrent !== undefined && remoteProfile.streakCurrent > 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="inline-flex items-center gap-2 text-[#716D7D]">
                      <Flame className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                      Streak
                    </span>
                    <span className="font-semibold text-[#201C2B] tabular-nums">
                      {remoteProfile.streakCurrent} days
                    </span>
                  </div>
                )}
                {displayedGamesCount > 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="inline-flex items-center gap-2 text-[#716D7D]">
                      <Gamepad2 className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                      Games played
                    </span>
                    <span className="font-semibold text-[#201C2B] tabular-nums">
                      {displayedGamesCount}
                    </span>
                  </div>
                )}
                {joinLabel && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="text-[#716D7D]">Joined</span>
                    <span className="font-semibold text-[#201C2B]">{joinLabel}</span>
                  </div>
                )}
              </div>
            </div>
          ) : loadingRemote && visibleGridPosts.length === 0 ? (
            <div className="flex items-center justify-center py-14 text-sm text-[#716D7D]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6C4CF1]" aria-hidden="true" />
              Loading posts…
            </div>
          ) : visibleGridPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#DDD7EE] text-[#8F899D]">
                {activeTab === 'reels' ? (
                  <Film className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Grid3x3 className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <p className="text-sm font-semibold text-[#201C2B]">
                {activeTab === 'reels' ? 'No Reels yet' : 'No posts yet'}
              </p>
              <p className="text-xs text-[#716D7D]">
                {activeTab === 'reels'
                  ? `Videos shared by ${displayName} will show up here.`
                  : `Photos and videos shared by ${displayName} will appear here.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-0.5 bg-[#EFEBF9]">
              {visibleGridPosts.map((post) => {
                const isVideo = isVideoPostMedia(post.imageUrl, post.storagePath);
                const { cleanCaption, thumbnailUrl } = extractThumbnailFromCaption(post.caption);
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    aria-label={cleanCaption || (isVideo ? 'View Reel' : 'View post')}
                    className="group relative aspect-square w-full overflow-hidden bg-[#181523] focus:outline-none"
                  >
                    {isVideo ? (
                      thumbnailUrl || getCloudinaryVideoPosterUrl(post.imageUrl) ? (
                        <img
                          src={thumbnailUrl || getCloudinaryVideoPosterUrl(post.imageUrl) || undefined}
                          alt={cleanCaption || 'Video thumbnail'}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <video
                          src={getPlayableVideoUrl(post.imageUrl) || undefined}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      )
                    ) : post.imageUrl?.trim() ? (
                      <img
                        src={post.imageUrl}
                        alt={cleanCaption || 'Post photo'}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : null}
                    {isVideo && (
                      <span className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
                        <Play className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Selected Post / Reel Viewer */}
      {selectedPost && (() => {
        const isVideo = isVideoPostMedia(selectedPost.imageUrl, selectedPost.storagePath);
        const { cleanCaption, thumbnailUrl } = extractThumbnailFromCaption(selectedPost.caption);
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-3"
            role="dialog"
            aria-modal="true"
            aria-label="Post preview"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedPost(null);
            }}
          >
            <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white text-[#201C2B] shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF9] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    initials={initials}
                    color={avatarColor}
                    photoUrl={photoURL}
                    size="sm"
                    shape="circle"
                    alt={displayName}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#201C2B]">{displayName}</p>
                    <p className="text-[11px] text-[#716D7D]">
                      {formatRelativeTime(selectedPost.createdAtMs)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPost(null)}
                  aria-label="Close post preview"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex max-h-[60dvh] items-center justify-center bg-black">
                {isVideo ? (
                  <video
                    src={getPlayableVideoUrl(selectedPost.imageUrl) || undefined}
                    poster={thumbnailUrl || getCloudinaryVideoPosterUrl(selectedPost.imageUrl) || undefined}
                    controls
                    autoPlay
                    playsInline
                    onError={(e) => {
                      if (
                        e.currentTarget.currentSrc !== selectedPost.imageUrl &&
                        e.currentTarget.dataset.rawFallback !== '1'
                      ) {
                        e.currentTarget.dataset.rawFallback = '1';
                        e.currentTarget.src = selectedPost.imageUrl;
                      }
                    }}
                    className="max-h-[60dvh] w-full object-contain"
                  />
                ) : selectedPost.imageUrl?.trim() ? (
                  <img
                    src={selectedPost.imageUrl}
                    alt={cleanCaption || 'Post photo'}
                    className="max-h-[60dvh] w-full object-contain"
                  />
                ) : null}
              </div>

              <div className="space-y-2 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-4 text-sm font-semibold text-[#201C2B]">
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="h-4 w-4 text-[#FF3040]" aria-hidden="true" />
                      <span className="tabular-nums">{selectedPost.likesCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="h-4 w-4 text-[#716D7D]" aria-hidden="true" />
                      <span className="tabular-nums">{selectedPost.commentsCount}</span>
                    </span>
                  </div>
                  {onOpenSharedLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPost(null);
                        onClose();
                        onOpenSharedLink({ postId: selectedPost.id, isReel: isVideo });
                      }}
                      className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                    >
                      {isVideo ? 'Open in Reels' : 'Open in Feed'}
                    </button>
                  )}
                </div>
                {cleanCaption && (
                  <p className="text-sm leading-snug text-[#201C2B]">{cleanCaption}</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Full-screen Cover Banner Lightbox */}
      {coverLightboxOpen && remoteProfile?.coverPhotoURL && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={`${displayName}'s cover banner preview`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setCoverLightboxOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setCoverLightboxOpen(false)}
            aria-label="Close cover preview"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={remoteProfile.coverPhotoURL}
            alt={`${displayName}'s cover banner`}
            referrerPolicy="no-referrer"
            className="max-h-[85dvh] w-full max-w-4xl rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Story Viewer (if friend has active 24h story) */}
      {showStoryViewer && storyGroup && (
        <StoryViewerModal
          group={storyGroup}
          selfUid={selfUid}
          onClose={() => setShowStoryViewer(false)}
          onRecordView={() => {}}
          onDeleteStatus={async () => {}}
        />
      )}
    </div>
  );
};

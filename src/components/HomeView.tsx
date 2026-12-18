import React, { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Flame,
  MessageCircle,
  MessageCircleHeart,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { DAILY_POLL_OPTIONS, DAILY_PROMPT_TITLE } from '../data/seedData';
import type {
  Community,
  DailyPollOption,
  DailyPromptReply,
  FriendRequestItem,
  GameId,
  ImageStatus,
  Person,
  PostComment,
  PostVisibility,
  Room,
  SocialPost,
  StatusGroup,
  StatusViewerEntry,
  TabId,
  UserProfile,
} from '../types';
import type { ProcessedImageResult } from '../services/storageMediaService';
import { computePollResults, getStreakSnapshot } from '../utils/appLogic';
import {
  getFriendRequestId,
  getRelationshipStatus,
  sortPeopleForDirectory,
} from '../utils/discoveryLogic';
import { Avatar } from './Avatar';
import { StoriesBar } from './social/StoriesBar';
import { StoryViewerModal } from './social/StoryViewerModal';
import { SocialFeedSection } from './social/SocialFeedSection';

interface HomeViewProps {
  profile: UserProfile;
  people: Person[];
  communities: Community[];
  joinedCommunityIds: string[];
  rooms: Room[];
  blockedIds: string[];
  dailyPollOptions?: DailyPollOption[];
  dailyPollVoteId: string | null;
  dailyPromptReplies: DailyPromptReply[];
  selfUid?: string;
  isLiveMode?: boolean;
  loadingPeople?: boolean;
  incomingRequests?: FriendRequestItem[];
  outgoingRequestUids?: string[];
  friendUids?: string[];
  posts?: SocialPost[];
  likedPostIds?: string[];
  commentsByPostId?: Record<string, PostComment[]>;
  statusGroups?: StatusGroup[];
  loadingPosts?: boolean;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  onCreatePost?: (params: {
    imageResult: ProcessedImageResult;
    caption: string;
    visibility: PostVisibility;
  }) => Promise<void>;
  onUpdatePost?: (postId: string, caption: string, visibility: PostVisibility) => Promise<void>;
  onDeletePost?: (post: SocialPost) => Promise<void>;
  onToggleLike?: (post: SocialPost) => Promise<void>;
  onAddComment?: (postId: string, text: string) => Promise<void>;
  onDeleteComment?: (postId: string, commentId: string) => Promise<void>;
  onSharePostToPerson?: (post: SocialPost, person: Person) => Promise<void> | void;
  onReportPost?: (post: SocialPost) => void;
  onPublishStatus?: (params: {
    imageResult: ProcessedImageResult;
    caption: string;
    visibility: PostVisibility;
  }) => Promise<void>;
  onRecordStatusView?: (status: ImageStatus) => void;
  onDeleteStatus?: (status: ImageStatus) => Promise<void>;
  onLoadStatusViewers?: (statusId: string) => Promise<StatusViewerEntry[]>;
  onRefreshPeople?: () => void;
  onSendFriendRequest?: (personId: string) => void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => void;
  onRejectFriendRequest?: (requestId: string) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onNavigate: (tab: TabId) => void;
  onStartGame: (gameId: GameId) => void;
  onVoteDailyPoll: (optionId: string) => void;
  onSubmitDailyReply: (text: string) => void;
  onToggleJoinCommunity: (communityId: string) => void;
  onOpenRoomPreview: (room: Room) => void;
  onMessagePerson: (person: Person) => void;
  onCallPerson?: (person: Person, mode: 'voice' | 'video') => void;
  onOpenProfile: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  people,
  communities,
  joinedCommunityIds,
  rooms,
  blockedIds,
  dailyPollOptions = DAILY_POLL_OPTIONS,
  dailyPollVoteId,
  dailyPromptReplies,
  selfUid,
  isLiveMode = false,
  loadingPeople = false,
  incomingRequests = [],
  outgoingRequestUids = [],
  friendUids = [],
  posts = [],
  likedPostIds = [],
  commentsByPostId = {},
  statusGroups = [],
  loadingPosts = false,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onSharePostToPerson,
  onReportPost,
  onPublishStatus,
  onRecordStatusView,
  onDeleteStatus,
  onLoadStatusViewers,
  onRefreshPeople,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRejectFriendRequest,
  onCancelFriendRequest,
  onNavigate,
  onStartGame,
  onVoteDailyPoll,
  onSubmitDailyReply,
  onToggleJoinCommunity,
  onOpenRoomPreview,
  onMessagePerson,
  onCallPerson,
  onOpenProfile,
}) => {
  const [replyDraft, setReplyDraft] = useState('');
  const [activeStoryAuthorUid, setActiveStoryAuthorUid] = useState<string | null>(null);
  const activeStoryGroup = activeStoryAuthorUid
    ? statusGroups.find((g) => g.authorUid === activeStoryAuthorUid) ?? null
    : null;

  const blockedSet = new Set(blockedIds);
  const incomingFromSet = useMemo(
    () => new Set(incomingRequests.map((r) => r.fromUid)),
    [incomingRequests],
  );
  const outgoingToSet = useMemo(() => new Set(outgoingRequestUids), [outgoingRequestUids]);
  const friendSet = useMemo(() => new Set(friendUids), [friendUids]);

  const activeFriends = people
    .filter((p) => (p.isFriend || friendSet.has(p.uid ?? p.id)) && !blockedSet.has(p.uid ?? p.id))
    .sort((a, b) => Number(Boolean(b.isOnline || b.activityStatus)) - Number(Boolean(a.isOnline || a.activityStatus)));

  const peopleToConnect = useMemo(() => {
    const candidates = people.filter((p) => {
      const uid = p.uid ?? p.id;
      if (selfUid && uid === selfUid) return false;
      if (blockedSet.has(uid)) return false;
      return getRelationshipStatus(p, incomingFromSet, outgoingToSet, friendSet) !== 'friend';
    });
    return sortPeopleForDirectory(candidates, incomingFromSet, outgoingToSet, friendSet);
  }, [people, selfUid, blockedIds, incomingFromSet, outgoingToSet, friendSet]);
  const pollResults = useMemo(
    () => computePollResults(dailyPollOptions, dailyPollVoteId),
    [dailyPollOptions, dailyPollVoteId],
  );
  const featuredRooms = rooms.slice(0, 2);
  const featuredCommunities = communities.slice(0, 2);
  const streak = useMemo(() => getStreakSnapshot(profile.streak), [profile.streak]);

  const handleReplySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!replyDraft.trim()) return;
    onSubmitDailyReply(replyDraft.trim());
    setReplyDraft('');
  };

  const handleStreakClick = () => {
    if (streak.activeToday) {
      onOpenProfile();
      return;
    }
    const target = document.getElementById('daily-table-heading');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-8">
      {/* 1. Greeting + streak badge + avatar */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Hey {profile.displayName}! Good to see you.
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Check in with today’s topic, join a hangout room, or message a friend at your own pace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="home-streak-badge"
            onClick={handleStreakClick}
            aria-label={
              streak.activeToday
                ? `Daily streak: ${streak.displayCount} ${streak.displayCount === 1 ? 'day' : 'days'}, active today. Open profile.`
                : `Daily streak: ${streak.displayCount} ${streak.displayCount === 1 ? 'day' : 'days'}. Jump to today’s check-in.`
            }
            className={`inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-left transition-colors whitespace-nowrap shrink-0 ${
              streak.activeToday
                ? 'border-[#FFC857] bg-[#FFF6DC] text-[#201C2B] hover:bg-[#FFEDC2]'
                : 'border-[#F5D67B] bg-[#FFF9E8] text-[#201C2B] hover:bg-[#FFF2CC]'
            }`}
          >
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                streak.activeToday ? 'bg-[#FFC857] text-[#201C2B]' : 'bg-[#FFEDC2] text-[#B45309]'
              }`}
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-sm font-semibold leading-tight text-[#201C2B] tabular-nums">
                {streak.displayCount}-day streak
              </span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  streak.activeToday ? 'text-[#175B40]' : 'text-[#7A5600]'
                }`}
              >
                {streak.activeToday && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                {streak.activeToday ? 'Active today' : 'Check in today'}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex min-h-[48px] items-center gap-3 rounded-2xl border border-[#E7E3F3] bg-white px-3.5 py-2 text-left hover:bg-[#F3F0FF] transition-colors"
          >
            <Avatar
              initials={profile.avatarInitials}
              color={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="sm"
              shape="circle"
              alt={profile.displayName}
            />
            <span className="hidden sm:block">
              <span className="block text-sm font-semibold text-[#201C2B] leading-tight">
                {profile.displayName}
              </span>
              <span className="block text-xs text-[#716D7D]">
                {profile.country} · {joinedCommunityIds.length} {joinedCommunityIds.length === 1 ? 'community' : 'communities'}
              </span>
            </span>
          </button>
        </div>
      </section>

      {/* Stories & Social Photo Feed */}
      {onPublishStatus && (
        <StoriesBar
          profile={profile}
          statusGroups={statusGroups}
          selfUid={selfUid ?? 'local-self'}
          onSelectGroup={(group) => setActiveStoryAuthorUid(group.authorUid)}
          onPublishStatus={onPublishStatus}
        />
      )}

      {onCreatePost && onUpdatePost && onDeletePost && onToggleLike && onAddComment && onDeleteComment && onSharePostToPerson && onReportPost && (
        <SocialFeedSection
          profile={profile}
          posts={posts}
          likedPostIds={likedPostIds}
          commentsByPostId={commentsByPostId}
          friends={activeFriends}
          selfUid={selfUid}
          isLiveMode={isLiveMode}
          loadingPosts={loadingPosts}
          hasMorePosts={hasMorePosts}
          loadingMorePosts={loadingMorePosts}
          onLoadMorePosts={onLoadMorePosts}
          onCreatePost={onCreatePost}
          onUpdatePost={onUpdatePost}
          onDeletePost={onDeletePost}
          onToggleLike={onToggleLike}
          onAddComment={onAddComment}
          onDeleteComment={onDeleteComment}
          onSharePostToPerson={onSharePostToPerson}
          onReportPost={onReportPost}
        />
      )}

      {/* 2. Daily Social Check-in & Global Table */}
      <section
        aria-labelledby="daily-table-heading"
        className="rounded-[22px] border border-[#E4DDF8] bg-[#F3F0FF] p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#6C4CF1]">
                Today’s Global Table · Daily check-in
              </p>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  streak.activeToday ? 'text-[#175B40]' : 'text-[#716D7D]'
                }`}
              >
                {streak.activeToday
                  ? `Today’s streak saved (${streak.displayCount}d)`
                  : 'Counts toward daily streak'}
              </span>
            </div>
            <h2
              id="daily-table-heading"
              className="font-display text-2xl font-semibold leading-snug text-[#201C2B]"
            >
              {DAILY_PROMPT_TITLE}
            </h2>
            <p className="text-[15px] text-[#524E5E]">
              Tap an answer to see how others around the world feel today, or leave a short note.
            </p>

            <div className="space-y-2.5">
              {pollResults.map((option) => {
                const selected = dailyPollVoteId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onVoteDailyPoll(option.id)}
                    aria-pressed={selected}
                    className={`relative flex min-h-[48px] w-full items-center justify-between gap-3 overflow-hidden rounded-[14px] border px-4 py-2.5 text-left text-[15px] font-medium transition-colors ${
                      selected
                        ? 'border-[#6C4CF1] bg-white text-[#201C2B]'
                        : 'border-[#E2DCF5] bg-white/85 text-[#201C2B] hover:bg-white'
                    }`}
                  >
                    {dailyPollVoteId && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-[#6C4CF1]/10 transition-all duration-300"
                        style={{ width: `${option.percentage}%` }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2">
                      {selected && <Check className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />}
                      <span>{option.label}</span>
                    </span>
                    {dailyPollVoteId && (
                      <span className="relative z-10 text-sm font-semibold text-[#6C4CF1] tabular-nums">
                        {option.percentage}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between rounded-[18px] border border-[#E7E3F3] bg-white p-5 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#201C2B]">
                  Notes from the circle
                </h3>
                <span className="text-xs text-[#716D7D] tabular-nums">
                  {dailyPromptReplies.length} shared today
                </span>
              </div>

              <div className="max-h-48 space-y-2.5 overflow-y-auto pr-1">
                {dailyPromptReplies.map((reply) => (
                  <div key={reply.id} className="flex items-start gap-3 rounded-xl bg-[#F8F7FC] p-3">
                    <Avatar initials={reply.authorInitials} color={reply.avatarColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#716D7D]">
                        <span className="text-[#201C2B]">{reply.authorName}</span> · {reply.regionLabel} · {reply.timestamp}
                      </p>
                      <p className="mt-0.5 text-sm leading-snug text-[#201C2B]">{reply.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleReplySubmit} className="flex items-center gap-2 pt-2 border-t border-[#F1EEF8]">
              <label htmlFor="daily-note-input" className="sr-only">
                Share a quick note on today’s topic
              </label>
              <input
                id="daily-note-input"
                type="text"
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Share a quick thought with the circle…"
                className="min-h-[44px] flex-1 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Share note"
                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] text-white hover:bg-[#5738DB]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 3. Quick social shortcuts */}
      <section aria-labelledby="quick-actions-heading">
        <h2 id="quick-actions-heading" className="font-display text-lg font-semibold text-[#201C2B] mb-3.5">
          What would feel good right now?
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="flex min-h-[76px] items-center gap-4 rounded-[18px] border border-[#E7E3F3] bg-white p-4 text-left hover:border-[#22C7B8]/70 hover:bg-[#F4FDFB] transition-colors"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E8FAF8] text-[#118C81]">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-[#201C2B]">Meet people</span>
              <span className="block text-sm text-[#716D7D]">People & communities</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('rooms')}
            className="flex min-h-[76px] items-center gap-4 rounded-[18px] border border-[#E7E3F3] bg-white p-4 text-left hover:border-[#FF6B70]/70 hover:bg-[#FFF8F8] transition-colors"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0F0] text-[#D94A4F]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-[#201C2B]">Join a room</span>
              <span className="block text-sm text-[#716D7D]">{rooms.length} live & upcoming rooms</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className="flex min-h-[76px] items-center gap-4 rounded-[18px] border border-[#E7E3F3] bg-white p-4 text-left hover:border-[#6C4CF1]/50 hover:bg-[#FAF9FE] transition-colors"
          >
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#6C4CF1]">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-[#201C2B]">Open chats</span>
              <span className="block text-sm text-[#716D7D]">Messages & calls</span>
            </span>
          </button>
        </div>
      </section>

      {/* 4. Communities & Rooms + 5. Friends are active */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section className="lg:col-span-8 space-y-5" aria-labelledby="recommended-heading">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="recommended-heading" className="font-display text-lg font-semibold text-[#201C2B]">
              Communities & rooms for you
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('rooms')}
              className="text-sm font-semibold text-[#6C4CF1] hover:underline whitespace-nowrap shrink-0"
            >
              All rooms
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {featuredCommunities.map((community) => {
              const joined = joinedCommunityIds.includes(community.id);
              return (
                <article
                  key={community.id}
                  className="flex flex-col rounded-[18px] border border-[#E7E3F3] bg-white p-5"
                >
                  <p className="text-sm text-[#716D7D] tabular-nums">
                    {community.category} · {community.region} · {community.memberCount} members
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#201C2B]">
                    {community.name}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-[#524E5E]">
                    {community.description}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F1EEF8] pt-3.5">
                    <button
                      type="button"
                      onClick={() => onToggleJoinCommunity(community.id)}
                      className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                        joined
                          ? 'bg-[#F1FBF6] text-[#175B40] border border-[#CBEEDA]'
                          : 'bg-[#F3F0FF] text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white'
                      }`}
                    >
                      {joined ? 'Joined' : 'Join circle'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('explore')}
                      className="text-sm font-semibold text-[#524E5E] hover:text-[#201C2B]"
                    >
                      See members
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="space-y-3">
            {featuredRooms.map((room) => (
              <div
                key={room.id}
                className="flex flex-col gap-4 rounded-[18px] border border-[#E7E3F3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm text-[#716D7D] tabular-nums">
                    {room.category} · {room.language} · {room.participantsCount} inside
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-semibold text-[#201C2B]">
                    {room.title}
                  </h3>
                  <p className="mt-1 text-sm text-[#716D7D]">{room.topic}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRoomPreview(room)}
                  className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-5 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
                >
                  Preview room
                </button>
              </div>
            ))}
          </div>

          {/* Optional social icebreaker strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#E7E3F3] bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6DC] text-[#9A6B00]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-base font-semibold text-[#201C2B]">
                  Need an easy icebreaker?
                </h3>
                <p className="text-sm text-[#716D7D]">
                  Start a 3-minute World Quiz, Draw & Guess, or Two Truths round with someone new.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStartGame('two-truths')}
              className="min-h-[42px] rounded-xl bg-[#F3F0FF] px-4 text-sm font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Try an icebreaker
            </button>
          </div>
        </section>

        <section className="lg:col-span-4 space-y-5" aria-labelledby="active-friends-heading">
          {incomingRequests.length > 0 && (
            <div className="space-y-3" aria-label="Friend requests">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-[#201C2B]">
                  Friend requests ({incomingRequests.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="text-sm font-semibold text-[#6C4CF1] hover:underline whitespace-nowrap shrink-0"
                >
                  See all
                </button>
              </div>
              <div className="rounded-[18px] border border-[#DDD7EE] bg-[#F3F0FF]/55 divide-y divide-[#E7E3F3]">
                {incomingRequests.map((req) => (
                  <div key={req.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        initials={req.fromInitials}
                        color={req.fromAvatarColor}
                        photoUrl={req.fromPhotoURL}
                        size="sm"
                        alt={req.fromName}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#201C2B]">
                          {req.fromName}
                        </p>
                        <p className="truncate text-xs text-[#716D7D]">
                          @{req.fromUsername} · {req.fromRegion}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAcceptFriendRequest?.(req)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectFriendRequest?.(req.id)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="active-friends-heading" className="font-display text-lg font-semibold text-[#201C2B]">
                Friends are active
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-sm font-semibold text-[#6C4CF1] hover:underline whitespace-nowrap shrink-0"
              >
                Inbox
              </button>
            </div>
            <div className="rounded-[18px] border border-[#E7E3F3] bg-white divide-y divide-[#F1EEF8]">
              {activeFriends.length === 0 ? (
                <div className="p-5 text-center space-y-2">
                  <MessageCircleHeart className="mx-auto h-7 w-7 text-[#6C4CF1]" aria-hidden="true" />
                  <p className="text-sm text-[#716D7D]">
                    No connected friends yet. Send a friend request below to chat and call anytime.
                  </p>
                </div>
              ) : (
                activeFriends.map((friend) => (
                  <div key={friend.id} className="flex items-center gap-3 p-4">
                    <div className="relative shrink-0">
                      <Avatar
                        initials={friend.initials}
                        color={friend.avatarColor}
                        photoUrl={friend.photoURL}
                        alt={friend.name}
                      />
                      {friend.isOnline && (
                        <span
                          aria-label="Online"
                          className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#2BAE7B]"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-[#201C2B]">
                        {friend.name}
                      </p>
                      <p className="truncate text-sm text-[#716D7D]">
                        {friend.activityStatus || (friend.isOnline ? 'Online now' : 'Connected friend')} · {friend.regionLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onCallPerson && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCallPerson(friend, 'voice')}
                            aria-label={`Voice call ${friend.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBEEDA] bg-[#F1FBF6] text-[#175B40] hover:bg-[#DCF5E8]"
                          >
                            <Phone className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCallPerson(friend, 'video')}
                            aria-label={`Video call ${friend.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#6C4CF1] text-white hover:bg-[#5738DB]"
                          >
                            <Video className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onMessagePerson(friend)}
                        className="min-h-[36px] rounded-xl border border-[#E7E3F3] px-3 py-1.5 text-sm font-semibold text-[#6C4CF1] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
                      >
                        Message
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3" aria-labelledby="people-to-add-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="people-to-add-heading" className="font-display text-lg font-semibold text-[#201C2B]">
                People you can add
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                {isLiveMode && onRefreshPeople && (
                  <button
                    type="button"
                    onClick={onRefreshPeople}
                    disabled={loadingPeople}
                    aria-label="Refresh people list"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E3F3] bg-white text-[#524E5E] hover:bg-[#F3F0FF] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loadingPeople ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="text-sm font-semibold text-[#6C4CF1] hover:underline whitespace-nowrap"
                >
                  See all
                </button>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#E7E3F3] bg-white divide-y divide-[#F1EEF8]">
              {peopleToConnect.length === 0 ? (
                <div className="p-5 text-center text-sm text-[#716D7D]">
                  {isLiveMode
                    ? 'Other logged-in members appear here automatically. Check Explore or Inbox -> New chat anytime.'
                    : 'You’ve connected with everyone currently in your starter circle!'}
                </div>
              ) : (
                peopleToConnect.slice(0, 5).map((person) => {
                  const status = getRelationshipStatus(
                    person,
                    incomingFromSet,
                    outgoingToSet,
                    friendSet,
                  );
                  const targetUid = person.uid ?? person.id;
                  const incomingMatch = incomingRequests.find((r) => r.fromUid === targetUid);
                  const outgoingReqId = selfUid ? getFriendRequestId(selfUid, targetUid) : null;

                  return (
                    <div key={person.id} className="flex items-center justify-between gap-2.5 p-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <Avatar
                            initials={person.initials}
                            color={person.avatarColor}
                            photoUrl={person.photoURL}
                            size="sm"
                            alt={person.name}
                          />
                          {person.isOnline && (
                            <span
                              aria-label="Online"
                              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#2BAE7B]"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#201C2B]">
                            {person.name}
                          </p>
                          <p className="truncate text-xs text-[#716D7D]">
                            {person.username ? `@${person.username} · ` : ''}
                            {person.regionLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {status === 'incoming_pending' && incomingMatch ? (
                          <button
                            type="button"
                            onClick={() => onAcceptFriendRequest?.(incomingMatch)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#2BAE7B] px-3 text-xs font-semibold text-white hover:bg-[#239367] whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Accept
                          </button>
                        ) : status === 'outgoing_pending' ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (outgoingReqId && onCancelFriendRequest) {
                                onCancelFriendRequest(outgoingReqId);
                              }
                            }}
                            disabled={!onCancelFriendRequest}
                            aria-label={`Cancel friend request to ${person.name}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#CBEEDA] bg-[#F1FBF6] px-3 text-xs font-semibold text-[#175B40] hover:bg-[#E4F7ED] whitespace-nowrap disabled:opacity-75"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Requested
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSendFriendRequest?.(person.id)}
                            aria-label={`Add friend ${person.name}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add friend
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onMessagePerson(person)}
                          aria-label={`Message ${person.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E3F3] text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#716D7D]">
            Exact location is never shown. Send a friend request to add someone to your circle and unlock direct voice & video calls.
          </p>
        </section>
      </div>

      {activeStoryGroup && onRecordStatusView && onDeleteStatus && (
        <StoryViewerModal
          group={activeStoryGroup}
          selfUid={selfUid ?? 'local-self'}
          onClose={() => setActiveStoryAuthorUid(null)}
          onRecordView={onRecordStatusView}
          onDeleteStatus={onDeleteStatus}
          onLoadViewers={onLoadStatusViewers}
        />
      )}
    </div>
  );
};

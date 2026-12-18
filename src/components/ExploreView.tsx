import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Gamepad2,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { COUNTRY_OPTIONS, INTEREST_OPTIONS, LANGUAGE_OPTIONS } from '../data/seedData';
import type { Community, FriendRequestItem, GameId, Person, RegionFilter } from '../types';
import { filterCommunities } from '../utils/appLogic';
import {
  filterDiscoverableUsers,
  getFriendRequestId,
  getRelationshipStatus,
} from '../utils/discoveryLogic';
import { Avatar } from './Avatar';

interface ExploreViewProps {
  people: Person[];
  communities: Community[];
  joinedCommunityIds: string[];
  blockedIds: string[];
  selfUid?: string;
  isLiveMode?: boolean;
  loadingPeople?: boolean;
  peopleError?: string | null;
  incomingRequests?: FriendRequestItem[];
  outgoingRequestUids?: string[];
  friendUids?: string[];
  onRefreshPeople?: () => void;
  onSendFriendRequest: (personId: string) => void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => void;
  onRejectFriendRequest?: (requestId: string) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onRemoveFriend?: (person: Person) => void;
  onInviteToGame: (person: Person, gameId: GameId) => void;
  onMessagePerson: (person: Person) => void;
  onCallPerson?: (person: Person, mode: 'voice' | 'video') => void;
  onToggleJoinCommunity: (communityId: string) => void;
  onOpenCommunityRoom: (roomId: string) => void;
  onBlockPerson: (person: Person) => void;
  onReportPerson: (person: Person) => void;
}

const REGIONS: RegionFilter[] = ['Worldwide', 'Nepal', 'Nearby'];

export const ExploreView: React.FC<ExploreViewProps> = ({
  people,
  communities,
  joinedCommunityIds,
  blockedIds,
  selfUid,
  isLiveMode = false,
  loadingPeople = false,
  peopleError = null,
  incomingRequests = [],
  outgoingRequestUids = [],
  friendUids = [],
  onRefreshPeople,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRejectFriendRequest,
  onCancelFriendRequest,
  onRemoveFriend,
  onInviteToGame,
  onMessagePerson,
  onCallPerson,
  onToggleJoinCommunity,
  onOpenCommunityRoom,
  onBlockPerson,
  onReportPerson,
}) => {
  const [section, setSection] = useState<'people' | 'communities'>('people');
  const [query, setQuery] = useState('');
  const [selectedInterest, setSelectedInterest] = useState<string>('All');
  const [selectedCountry, setSelectedCountry] = useState<string>('All');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [region, setRegion] = useState<RegionFilter>('Worldwide');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  const incomingFromSet = useMemo(
    () => new Set(incomingRequests.map((r) => r.fromUid)),
    [incomingRequests],
  );
  const outgoingToSet = useMemo(() => new Set(outgoingRequestUids), [outgoingRequestUids]);
  const friendSet = useMemo(() => new Set(friendUids), [friendUids]);

  const filteredPeople = useMemo(
    () =>
      filterDiscoverableUsers(people, {
        query,
        region,
        country: selectedCountry,
        language: selectedLanguage,
        interest: selectedInterest,
        blockedIds,
        selfUid,
      }),
    [
      people,
      query,
      region,
      selectedCountry,
      selectedLanguage,
      selectedInterest,
      blockedIds,
      selfUid,
    ],
  );

  const filteredCommunities = useMemo(
    () => filterCommunities(communities, query, region),
    [communities, query, region],
  );

  const selectedPerson = selectedPersonId
    ? people.find((p) => p.id === selectedPersonId) ?? null
    : null;

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedInterest !== 'All' ||
    selectedCountry !== 'All' ||
    selectedLanguage !== 'All' ||
    region !== 'Worldwide';

  const resetFilters = () => {
    setQuery('');
    setSelectedInterest('All');
    setSelectedCountry('All');
    setSelectedLanguage('All');
    setRegion('Worldwide');
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Explore
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Discover people by country, language, username, or shared interests. Exact location is never shared.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLiveMode && onRefreshPeople && section === 'people' && (
            <button
              type="button"
              onClick={onRefreshPeople}
              disabled={loadingPeople}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[14px] border border-[#DDD7EE] bg-white px-3.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingPeople ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          )}
          <div className="inline-flex rounded-[14px] bg-[#F3F0FF] p-1">
            <button
              type="button"
              onClick={() => setSection('people')}
              aria-pressed={section === 'people'}
              className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === 'people' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              People
            </button>
            <button
              type="button"
              onClick={() => setSection('communities')}
              aria-pressed={section === 'communities'}
              className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === 'communities' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              Communities
            </button>
          </div>
        </div>
      </header>

      {/* Top controls */}
      <div className="space-y-3 rounded-[18px] border border-[#E7E3F3] bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="explore-search" className="sr-only">
              Search people, usernames, interests, or communities
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#716D7D]"
              aria-hidden="true"
            />
            <input
              id="explore-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                section === 'people'
                  ? 'Search @username, name, language, or interests'
                  : 'Search communities or topics'
              }
              className="min-h-[44px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] pl-10 pr-4 text-[15px] text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Region filter"
            className="inline-flex rounded-[14px] bg-[#F3F0FF] p-1 shrink-0"
          >
            {REGIONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRegion(item)}
                aria-pressed={region === item}
                className={`min-h-[40px] rounded-xl px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  region === item
                    ? 'bg-white text-[#6C4CF1] shadow-xs'
                    : 'text-[#524E5E] hover:text-[#201C2B]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {section === 'people' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="explore-country" className="sr-only">
                  Filter by country
                </label>
                <select
                  id="explore-country"
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm font-medium text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                >
                  <option value="All">All countries</option>
                  {COUNTRY_OPTIONS.filter((c) => c !== 'Prefer not to say').map((country) => (
                    <option key={country} value={country}>
                      Country: {country}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="explore-language" className="sr-only">
                  Filter by language
                </label>
                <select
                  id="explore-language"
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm font-medium text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                >
                  <option value="All">All languages</option>
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      Language: {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Interest filters">
              {['All', ...INTEREST_OPTIONS.slice(0, 7)].map((interest) => (
                <button
                  key={interest}
                  type="button"
                  onClick={() => setSelectedInterest(interest)}
                  aria-pressed={selectedInterest === interest}
                  className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedInterest === interest
                      ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                      : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
                  }`}
                >
                  {interest}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Incoming Friend Requests */}
      {section === 'people' && incomingRequests.length > 0 && (
        <section
          aria-label="Incoming friend requests"
          className="rounded-[20px] border border-[#DDD7EE] bg-[#F3F0FF]/70 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#201C2B]">
              Friend requests ({incomingRequests.length})
            </h2>
            <span className="text-xs font-medium text-[#6C4CF1]">Synced with Cloud Firestore</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E3F3] bg-white p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    initials={req.fromInitials}
                    color={req.fromAvatarColor}
                    photoUrl={req.fromPhotoURL}
                    size="md"
                    alt={req.fromName}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-sm text-[#201C2B]">
                      {req.fromName}
                    </p>
                    <p className="truncate text-xs text-[#716D7D]">
                      @{req.fromUsername} · {req.fromRegion} · {req.fromLanguage}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAcceptFriendRequest?.(req)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectFriendRequest?.(req.id)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* People or Communities grid */}
      {section === 'people' ? (
        peopleError ? (
          <div className="rounded-[20px] border border-[#F5C5C7] bg-[#FFF5F5] p-8 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-[#9E262B]">
              Couldn’t load the global directory right now.
            </p>
            <p className="text-sm text-[#9E262B]">{peopleError}</p>
            {onRefreshPeople && (
              <button
                type="button"
                onClick={onRefreshPeople}
                className="min-h-[42px] rounded-[14px] bg-white px-4 text-sm font-semibold text-[#9E262B] border border-[#F5C5C7]"
              >
                Try again
              </button>
            )}
          </div>
        ) : loadingPeople ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {[1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="h-52 animate-pulse rounded-[18px] border border-[#E7E3F3] bg-white p-5"
              />
            ))}
          </div>
        ) : filteredPeople.length === 0 ? (
          <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-10 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-[#201C2B]">
              {isLiveMode && !hasActiveFilters
                ? 'Waiting for more global friends to appear.'
                : 'Your next good conversation could start right here.'}
            </p>
            <p className="text-sm text-[#716D7D]">
              {isLiveMode && !hasActiveFilters
                ? 'Other signed-in accounts with discovery set to Everyone will appear here automatically. You can also explore communities in the meantime!'
                : 'No profiles matched this filter right now. Try clearing your search or choosing All countries.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] rounded-[14px] bg-[#F3F0FF] px-5 py-2 text-sm font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white transition-colors"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSection('communities')}
                className="min-h-[44px] rounded-[14px] bg-[#F3F0FF] px-5 py-2 text-sm font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white transition-colors"
              >
                Browse communities
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredPeople.map((person) => {
              const status = getRelationshipStatus(
                person,
                incomingFromSet,
                outgoingToSet,
                friendSet,
              );
              const targetUid = person.uid || person.id;
              const incomingReq = incomingRequests.find((r) => r.fromUid === targetUid);
              const outgoingReqId = selfUid ? getFriendRequestId(selfUid, targetUid) : null;
              return (
                <article
                  key={person.id}
                  className="flex flex-col rounded-[18px] border border-[#E7E3F3] bg-white p-5"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="relative shrink-0">
                      <Avatar
                        initials={person.initials}
                        color={person.avatarColor}
                        photoUrl={person.photoURL}
                        size="lg"
                        alt={person.name}
                      />
                      {person.isOnline && (
                        <span
                          aria-label="Online"
                          className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#2BAE7B]"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="truncate font-display text-lg font-semibold text-[#201C2B]">
                          {person.name}
                        </h2>
                        {status === 'friend' && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F1FBF6] px-2 py-0.5 text-[11px] font-semibold text-[#175B40]">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            Friend
                          </span>
                        )}
                      </div>
                      {person.username && (
                        <p className="truncate text-xs font-medium text-[#6C4CF1]">
                          @{person.username}
                        </p>
                      )}
                      <p className="truncate text-sm text-[#716D7D]">
                        {person.regionLabel} · {person.language}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3.5 flex-1 text-[15px] leading-relaxed text-[#201C2B]">
                    {person.intro}
                  </p>

                  <p className="mt-3 text-sm text-[#716D7D]">
                    {person.interests.join(' · ')}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F1EEF8] pt-4">
                    {status === 'friend' ? (
                      <>
                        {onCallPerson && (
                          <>
                            <button
                              type="button"
                              onClick={() => onCallPerson(person, 'voice')}
                              aria-label={`Voice call ${person.name}`}
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#22C7B8] px-3.5 py-2 text-sm font-semibold text-[#112A27] hover:bg-[#1BB5A7] whitespace-nowrap"
                            >
                              <Phone className="h-4 w-4" aria-hidden="true" />
                              Voice
                            </button>
                            <button
                              type="button"
                              onClick={() => onCallPerson(person, 'video')}
                              aria-label={`Video call ${person.name}`}
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                            >
                              <Video className="h-4 w-4" aria-hidden="true" />
                              Video
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onMessagePerson(person)}
                          aria-label={`Chat with ${person.name}`}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                        >
                          <MessageSquare className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                          Chat
                        </button>
                      </>
                    ) : status === 'incoming_pending' && incomingReq ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onAcceptFriendRequest?.(incomingReq)}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#2BAE7B] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#239367] whitespace-nowrap"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectFriendRequest?.(incomingReq.id)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43] whitespace-nowrap"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => onMessagePerson(person)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                          Chat
                        </button>
                      </>
                    ) : status === 'outgoing_pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (outgoingReqId && onCancelFriendRequest) {
                              onCancelFriendRequest(outgoingReqId);
                            }
                          }}
                          disabled={!onCancelFriendRequest}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#CBEEDA] bg-[#F1FBF6] px-3.5 py-2 text-sm font-semibold text-[#175B40] hover:bg-[#E4F7ED] whitespace-nowrap disabled:opacity-75"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Requested
                        </button>
                        <button
                          type="button"
                          onClick={() => onMessagePerson(person)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                          Chat
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSendFriendRequest(person.id)}
                          aria-label={`Add friend ${person.name}`}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                        >
                          <UserPlus className="h-4 w-4" aria-hidden="true" />
                          Add friend
                        </button>
                        <button
                          type="button"
                          onClick={() => onMessagePerson(person)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                          Say hello
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(person.id)}
                      className="min-h-[42px] rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                    >
                      Profile
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredCommunities.length === 0 ? (
        <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-10 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-[#201C2B]">
            No communities matched that search.
          </p>
          <p className="text-sm text-[#716D7D]">
            Try switching to Worldwide or clearing the search box.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredCommunities.map((community) => {
            const joined = joinedCommunityIds.includes(community.id);
            return (
              <article
                key={community.id}
                className="flex flex-col rounded-[20px] border border-[#E7E3F3] bg-white p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-[#716D7D]">
                      {community.category} · {community.region}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#201C2B]">
                      {community.name}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#524E5E] tabular-nums">
                    <Users className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                    {community.memberCount}
                  </span>
                </div>

                <p className="mt-2.5 flex-1 text-[15px] leading-relaxed text-[#524E5E]">
                  {community.description}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#F1EEF8] pt-4">
                  <button
                    type="button"
                    onClick={() => onToggleJoinCommunity(community.id)}
                    className={`min-h-[44px] rounded-[14px] px-5 text-sm font-semibold transition-colors ${
                      joined
                        ? 'border border-[#CBEEDA] bg-[#F1FBF6] text-[#175B40]'
                        : 'bg-[#6C4CF1] text-white hover:bg-[#5738DB]'
                    }`}
                  >
                    {joined ? 'Joined' : 'Join community'}
                  </button>
                  {community.linkedRoomId && (
                    <button
                      type="button"
                      onClick={() => onOpenCommunityRoom(community.linkedRoomId!)}
                      className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                    >
                      Open hangout room
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Profile Detail Modal with Friendships, Block & Report */}
      {selectedPerson && (() => {
        const selectedStatus = getRelationshipStatus(
          selectedPerson,
          incomingFromSet,
          outgoingToSet,
          friendSet,
        );
        const targetUid = selectedPerson.uid || selectedPerson.id;
        const incomingMatch = incomingRequests.find((r) => r.fromUid === targetUid);
        const outgoingId = selfUid ? getFriendRequestId(selfUid, targetUid) : null;

        return (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="person-modal-title"
          >
            <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <Avatar
                    initials={selectedPerson.initials}
                    color={selectedPerson.avatarColor}
                    photoUrl={selectedPerson.photoURL}
                    size="xl"
                    alt={selectedPerson.name}
                  />
                  <div>
                    <h2 id="person-modal-title" className="font-display text-xl font-semibold text-[#201C2B]">
                      {selectedPerson.name}
                    </h2>
                    {selectedPerson.username && (
                      <p className="text-xs font-semibold text-[#6C4CF1]">
                        @{selectedPerson.username}
                      </p>
                    )}
                    <p className="text-sm text-[#716D7D]">
                      {selectedPerson.regionLabel} · {selectedPerson.language}
                    </p>
                    {selectedPerson.activityStatus && (
                      <p className="mt-0.5 text-sm font-medium text-[#2BAE7B]">
                        {selectedPerson.activityStatus}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPersonId(null)}
                  aria-label="Close profile dialog"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mt-4 text-[15px] leading-relaxed text-[#201C2B]">
                {selectedPerson.intro}
              </p>
              <p className="mt-3 text-sm text-[#716D7D]">
                Interests: {selectedPerson.interests.join(' · ')}
              </p>

              <div className="mt-5 space-y-2.5">
                {selectedStatus === 'friend' && onCallPerson && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onCallPerson(selectedPerson, 'voice');
                        setSelectedPersonId(null);
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[14px] bg-[#22C7B8] px-4 py-2.5 text-sm font-semibold text-[#112A27] hover:bg-[#1BB5A7]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      Voice call
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCallPerson(selectedPerson, 'video');
                        setSelectedPersonId(null);
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5738DB]"
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                      Video call
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onMessagePerson(selectedPerson);
                    setSelectedPersonId(null);
                  }}
                  className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold ${
                    selectedStatus === 'friend' && onCallPerson
                      ? 'border border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
                      : 'bg-[#6C4CF1] text-white hover:bg-[#5738DB]'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  {selectedStatus === 'friend' ? 'Continue in chat' : 'Send message request'}
                </button>

                {selectedStatus === 'friend' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onInviteToGame(selectedPerson, selectedPerson.favoriteGame);
                      setSelectedPersonId(null);
                    }}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                  >
                    <Gamepad2 className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                    Play a game together
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    data-testid="explore-game-locked"
                    title={`Add ${selectedPerson.name} as a friend first to play games together`}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#E7E3F3] bg-[#F8F7FC] px-4 py-2.5 text-sm font-semibold text-[#716D7D] cursor-not-allowed"
                  >
                    <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                    Add friend to play together
                  </button>
                )}

                {selectedStatus === 'friend' && onRemoveFriend && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveFriend(selectedPerson);
                      setSelectedPersonId(null);
                    }}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#524E5E] hover:bg-[#FFF5F5] hover:text-[#D93D43]"
                  >
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                    Remove friend
                  </button>
                )}

                {selectedStatus === 'incoming_pending' && incomingMatch && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onAcceptFriendRequest?.(incomingMatch);
                        setSelectedPersonId(null);
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[14px] bg-[#2BAE7B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#239367]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRejectFriendRequest?.(incomingMatch.id);
                        setSelectedPersonId(null);
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Decline
                    </button>
                  </div>
                )}

                {selectedStatus === 'outgoing_pending' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (outgoingId && onCancelFriendRequest) {
                        onCancelFriendRequest(outgoingId);
                      }
                    }}
                    disabled={!onCancelFriendRequest}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-70"
                  >
                    <Check className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                    {onCancelFriendRequest ? 'Friend request sent · Cancel' : 'Friend request sent'}
                  </button>
                )}

                {selectedStatus === 'none' && (
                  <button
                    type="button"
                    onClick={() => onSendFriendRequest(selectedPerson.id)}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Add friend
                  </button>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#F1EEF8] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    onBlockPerson(selectedPerson);
                    setSelectedPersonId(null);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#D93D43] hover:bg-[#FFF0F0]"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  Block {selectedPerson.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onReportPerson(selectedPerson);
                    setSelectedPersonId(null);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                >
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Report
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

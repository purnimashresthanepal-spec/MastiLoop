import React, { useMemo, useState } from 'react';
import {
  Gamepad2,
  Search,
  ShieldAlert,
  UserPlus,
  Check,
  X,
  Ban,
  MessageSquare,
  Users,
} from 'lucide-react';
import { INTEREST_OPTIONS } from '../data/seedData';
import type { Community, GameId, Person, RegionFilter } from '../types';
import { filterCommunities, filterPeople } from '../utils/appLogic';
import { Avatar } from './Avatar';

interface ExploreViewProps {
  people: Person[];
  communities: Community[];
  joinedCommunityIds: string[];
  blockedIds: string[];
  onSendFriendRequest: (personId: string) => void;
  onInviteToGame: (person: Person, gameId: GameId) => void;
  onMessagePerson: (person: Person) => void;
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
  onSendFriendRequest,
  onInviteToGame,
  onMessagePerson,
  onToggleJoinCommunity,
  onOpenCommunityRoom,
  onBlockPerson,
  onReportPerson,
}) => {
  const [section, setSection] = useState<'people' | 'communities'>('people');
  const [query, setQuery] = useState('');
  const [selectedInterest, setSelectedInterest] = useState<string>('All');
  const [region, setRegion] = useState<RegionFilter>('Worldwide');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  const filteredPeople = useMemo(
    () => filterPeople(people, query, selectedInterest, region, blockedIds),
    [people, query, selectedInterest, region, blockedIds],
  );

  const filteredCommunities = useMemo(
    () => filterCommunities(communities, query, region),
    [communities, query, region],
  );

  const selectedPerson = selectedPersonId
    ? people.find((p) => p.id === selectedPersonId) ?? null
    : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Explore
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Discover people and country communities through shared interests. Exact location is never shared.
          </p>
        </div>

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
      </header>

      {/* Top controls */}
      <div className="space-y-3 rounded-[18px] border border-[#E7E3F3] bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="explore-search" className="sr-only">
              Search people, interests, or communities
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
                  ? 'Search interests, languages, or names'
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
        )}
      </div>

      {/* People or Communities grid */}
      {section === 'people' ? (
        filteredPeople.length === 0 ? (
          <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-10 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-[#201C2B]">
              Your next good conversation could start right here.
            </p>
            <p className="text-sm text-[#716D7D]">
              No profiles matched this filter right now. Try clearing your search or choosing Worldwide.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedInterest('All');
                setRegion('Worldwide');
              }}
              className="min-h-[44px] rounded-[14px] bg-[#F3F0FF] px-5 py-2 text-sm font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white transition-colors"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredPeople.map((person) => (
              <article
                key={person.id}
                className="flex flex-col rounded-[18px] border border-[#E7E3F3] bg-white p-5"
              >
                <div className="flex items-start gap-3.5">
                  <Avatar initials={person.initials} color={person.avatarColor} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-lg font-semibold text-[#201C2B]">
                      {person.name}
                    </h2>
                    <p className="text-sm text-[#716D7D]">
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
                  <button
                    type="button"
                    onClick={() => onMessagePerson(person)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    Say hello
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPersonId(person.id)}
                    className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-3.5 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                  >
                    View profile
                  </button>
                </div>
              </article>
            ))}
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

      {/* Profile Detail Modal with visible Block & Report */}
      {selectedPerson && (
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
                  size="xl"
                />
                <div>
                  <h2 id="person-modal-title" className="font-display text-xl font-semibold text-[#201C2B]">
                    {selectedPerson.name}
                  </h2>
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
              <button
                type="button"
                onClick={() => {
                  onMessagePerson(selectedPerson);
                  setSelectedPersonId(null);
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5738DB]"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                {selectedPerson.isFriend ? 'Continue in chat' : 'Send message request'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onInviteToGame(selectedPerson, selectedPerson.favoriteGame);
                  setSelectedPersonId(null);
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                Invite to an icebreaker
              </button>

              {!selectedPerson.isFriend && (
                <button
                  type="button"
                  disabled={selectedPerson.friendRequestSent}
                  onClick={() => onSendFriendRequest(selectedPerson.id)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-70"
                >
                  {selectedPerson.friendRequestSent ? (
                    <>
                      <Check className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                      Friend request sent
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Add to circle
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Clearly separated safety controls */}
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
      )}
    </div>
  );
};

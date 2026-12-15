import type { FriendRequestItem, Person, RegionFilter, RelationshipStatus } from '../types';
import type { FirestoreUserProfileDoc } from './profileSyncLogic';

export function getOrderedFriendshipId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function getFriendRequestId(fromUid: string, toUid: string): string {
  return `${fromUid}_${toUid}`;
}

export function inferRegionGroup(country: string): Person['regionGroup'] {
  const normalized = country.trim().toLowerCase();
  if (normalized === 'nepal') return 'Nepal';
  if (normalized === 'india' || normalized === 'bhutan' || normalized === 'bangladesh') {
    return 'Nearby';
  }
  return 'Worldwide';
}

export function mapRemoteUserToPerson(
  docData: Partial<FirestoreUserProfileDoc> & { uid: string },
  friendUids: Set<string>,
  outgoingRequestUids: Set<string>,
): Person {
  const country = docData.country || 'Worldwide';
  const showPresence = docData.showActivityStatus !== false;
  const isOnline = showPresence && Boolean(docData.isOnline);
  const name = docData.displayName || 'MastiLoop Member';

  return {
    id: docData.uid,
    uid: docData.uid,
    username: docData.username,
    name,
    initials: docData.avatarInitials || name.slice(0, 2).toUpperCase(),
    avatarColor: docData.avatarColor || '#6C4CF1',
    photoURL: docData.photoURL,
    country,
    regionLabel: country,
    regionGroup: inferRegionGroup(country),
    language: docData.language || 'English',
    interests: Array.isArray(docData.interests) ? docData.interests : [],
    intro: docData.bio || 'Happy to meet new friends on MastiLoop.',
    activityStatus: isOnline ? 'Online now' : undefined,
    isOnline,
    isFriend: friendUids.has(docData.uid),
    friendRequestSent: outgoingRequestUids.has(docData.uid),
    favoriteGame: 'world-quiz',
  };
}

export interface DiscoveryFilterOptions {
  query: string;
  region: RegionFilter;
  country: string;
  language: string;
  interest: string;
  blockedIds: string[];
  selfUid?: string;
}

export function filterDiscoverableUsers(
  people: Person[],
  options: DiscoveryFilterOptions,
): Person[] {
  const normalizedQuery = options.query.trim().toLowerCase().replace(/^@/, '');
  const blockedSet = new Set(options.blockedIds);

  return people.filter((person) => {
    const personUid = person.uid ?? person.id;
    if (options.selfUid && personUid === options.selfUid) return false;
    if (blockedSet.has(person.id) || (person.uid && blockedSet.has(person.uid))) return false;

    if (options.region !== 'Worldwide' && person.regionGroup !== options.region) {
      return false;
    }

    if (options.country !== 'All') {
      const targetCountry = (person.country ?? person.regionLabel).toLowerCase();
      if (targetCountry !== options.country.toLowerCase()) return false;
    }

    if (options.language !== 'All') {
      if (!person.language.toLowerCase().includes(options.language.toLowerCase())) {
        return false;
      }
    }

    if (options.interest !== 'All' && !person.interests.includes(options.interest)) {
      return false;
    }

    if (normalizedQuery) {
      const haystack = [
        person.name,
        person.username ?? '',
        person.country ?? '',
        person.regionLabel,
        person.language,
        person.intro,
        ...person.interests,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });
}

export function getRelationshipStatus(
  person: Pick<Person, 'id' | 'uid' | 'isFriend' | 'friendRequestSent'>,
  incomingPendingFromUids: Set<string>,
  outgoingPendingToUids: Set<string>,
  friendUids: Set<string>,
): RelationshipStatus {
  const targetId = person.uid ?? person.id;
  if (person.isFriend || friendUids.has(targetId)) {
    return 'friend';
  }
  if (incomingPendingFromUids.has(targetId)) {
    return 'incoming_pending';
  }
  if (person.friendRequestSent || outgoingPendingToUids.has(targetId)) {
    return 'outgoing_pending';
  }
  return 'none';
}

export function splitFriendRequestsForUser(
  requests: FriendRequestItem[],
  currentUid: string,
): {
  incomingPending: FriendRequestItem[];
  outgoingPending: FriendRequestItem[];
} {
  const incomingPending: FriendRequestItem[] = [];
  const outgoingPending: FriendRequestItem[] = [];

  for (const req of requests) {
    if (req.status !== 'pending') continue;
    if (req.toUid === currentUid) incomingPending.push(req);
    else if (req.fromUid === currentUid) outgoingPending.push(req);
  }

  return { incomingPending, outgoingPending };
}

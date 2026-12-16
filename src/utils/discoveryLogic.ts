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

export function searchPeopleDirectory(people: Person[], query: string): Person[] {
  const normalizedQuery = query.trim().toLowerCase().replace(/^@/, '');
  if (!normalizedQuery) return people;

  return people.filter((person) => {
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
    return haystack.includes(normalizedQuery);
  });
}

export function sortPeopleForDirectory(
  people: Person[],
  incomingPendingFromUids: Set<string>,
  outgoingPendingToUids: Set<string>,
  friendUids: Set<string>,
): Person[] {
  const rank = (person: Person): number => {
    const status = getRelationshipStatus(
      person,
      incomingPendingFromUids,
      outgoingPendingToUids,
      friendUids,
    );
    if (status === 'incoming_pending') return 0;
    if (status === 'friend') return 1;
    if (status === 'outgoing_pending') return 2;
    return 3;
  };

  return [...people].sort((a, b) => {
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    const onlineDiff = Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline));
    if (onlineDiff !== 0) return onlineDiff;
    return a.name.localeCompare(b.name);
  });
}

export function mergeRemoteAndRequestPeople(
  remoteUsers: (Partial<FirestoreUserProfileDoc> & { uid: string })[],
  incomingPending: FriendRequestItem[],
  friendUids: Set<string>,
  outgoingRequestUids: Set<string>,
  selfUid?: string,
): Person[] {
  const byUid = new Map<string, Person>();

  for (const user of remoteUsers) {
    if (selfUid && user.uid === selfUid) continue;
    byUid.set(user.uid, mapRemoteUserToPerson(user, friendUids, outgoingRequestUids));
  }

  for (const req of incomingPending) {
    if (selfUid && req.fromUid === selfUid) continue;
    if (byUid.has(req.fromUid)) continue;
    const region = req.fromRegion || 'Worldwide';
    byUid.set(req.fromUid, {
      id: req.fromUid,
      uid: req.fromUid,
      username: req.fromUsername,
      name: req.fromName || 'MastiLoop Member',
      initials: req.fromInitials || (req.fromName || 'ML').slice(0, 2).toUpperCase(),
      avatarColor: req.fromAvatarColor || '#6C4CF1',
      photoURL: req.fromPhotoURL,
      country: region,
      regionLabel: region,
      regionGroup: inferRegionGroup(region),
      language: req.fromLanguage || 'English',
      interests: [],
      intro: 'Sent you a friend request on MastiLoop.',
      isOnline: false,
      isFriend: friendUids.has(req.fromUid),
      friendRequestSent: outgoingRequestUids.has(req.fromUid),
      favoriteGame: 'world-quiz',
    });
  }

  return Array.from(byUid.values());
}


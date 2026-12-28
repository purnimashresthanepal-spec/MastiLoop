import type {
  Community,
  DailyPollOption,
  DailyPromptReply,
  Room,
  RoomMessage,
  SafetyReport,
  TwoTruthsItem,
} from '../types';

// Verbatim boundary constants synchronized with firebase-blueprint.json & firestore.rules
export const COMMUNITY_LIMITS = {
  TOPIC_ID: 'global_daily_table' as const,
  POLL_OPTION_IDS: ['tea', 'walk', 'chat', 'sketch'] as const,
  COMMUNITY_IDS: ['com-nepal', 'com-travel', 'com-lang', 'com-creative'] as const,
  ROOM_IDS: ['r-travel', 'r-lang', 'r-game-night', 'r-tea'] as const,
  ROOM_CATEGORIES: ['Culture', 'Language Exchange', 'Games', 'Hangout'] as const,
  CUSTOM_ROOM_ID_PATTERN: /^room_[a-zA-Z0-9_-]{4,64}$/,
  ROOM_TITLE_MIN: 3,
  ROOM_TITLE_MAX: 60,
  ROOM_TOPIC_MAX: 160,
  ROOM_DESCRIPTION_MAX: 320,
  ROOM_LANGUAGE_MAX: 32,
  ROOM_RULE_MAX: 120,
  ROOM_RULES_MAX: 5,
  ID_MAX: 128,
  NAME_MAX: 28,
  INITIALS_MAX: 4,
  REGION_MAX: 64,
  DAILY_NOTE_MAX: 280,
  ROOM_MESSAGE_MAX: 1000,
  TWO_TRUTHS_STMT_MIN: 5,
  TWO_TRUTHS_STMT_MAX: 180,
  TWO_TRUTHS_EXPLANATION_MAX: 280,
  REPORT_TARGET_NAME_MAX: 80,
  REPORT_REASON_MAX: 120,
  REPORT_DETAILS_MAX: 1000,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
} as const;

export type ValidPollOptionId = (typeof COMMUNITY_LIMITS.POLL_OPTION_IDS)[number];
export type ValidCommunityId = (typeof COMMUNITY_LIMITS.COMMUNITY_IDS)[number];
export type ValidRoomId = (typeof COMMUNITY_LIMITS.ROOM_IDS)[number];

export interface FirestoreDailyPollVoteRecord {
  id: string;
  topicId: string;
  voterUid: string;
  optionId: string;
  createdAtMs: number;
}

export interface FirestoreDailyNoteRecord {
  id: string;
  topicId: string;
  authorUid: string;
  authorName: string;
  authorInitials: string;
  avatarColor: string;
  regionLabel: string;
  text: string;
  createdAtMs: number;
}

export interface FirestoreCommunityMembershipRecord {
  id: string;
  communityId: string;
  uid: string;
  active: boolean;
  createdAtMs: number;
}

export interface FirestoreRoomRecord {
  id: string;
  title: string;
  topic: string;
  description: string;
  category: Room['category'];
  language: string;
  hostUid: string;
  hostName: string;
  hostInitials: string;
  hostColor: string;
  rules: string[];
  createdAtMs: number;
}

export interface CreateRoomInput {
  title: string;
  topic: string;
  description?: string;
  category: Room['category'];
  language: string;
  rules?: string[];
}

export interface FirestoreRoomMessageRecord {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderInitials: string;
  avatarColor: string;
  text: string;
  createdAtMs: number;
}

export interface FirestoreTwoTruthsRecord {
  id: string;
  status: 'published';
  authorUid: string;
  authorName: string;
  authorInitials: string;
  avatarColor: string;
  regionLabel: string;
  statements: [string, string, string];
  lieIndex: 0 | 1 | 2;
  explanation: string;
  createdAtMs: number;
}

export interface FirestoreSafetyReportRecord {
  id: string;
  reporterUid: string;
  targetType: 'person' | 'room' | 'message' | 'post';
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  status: 'submitted';
  createdAtMs: number;
}

export function clampField(
  value: string | undefined | null,
  maxLength: number,
  fallback = '',
): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

export function clampAvatarColor(color: string | undefined | null, fallback = '#6C4CF1'): string {
  if (color && COMMUNITY_LIMITS.HEX_COLOR_PATTERN.test(color)) {
    return color;
  }
  return fallback;
}

export function isValidPollOptionId(optionId: string): optionId is ValidPollOptionId {
  return (COMMUNITY_LIMITS.POLL_OPTION_IDS as readonly string[]).includes(optionId);
}

export function isValidCommunityId(communityId: string): communityId is ValidCommunityId {
  return (COMMUNITY_LIMITS.COMMUNITY_IDS as readonly string[]).includes(communityId);
}

export function isValidRoomId(roomId: string): boolean {
  if ((COMMUNITY_LIMITS.ROOM_IDS as readonly string[]).includes(roomId)) {
    return true;
  }
  return COMMUNITY_LIMITS.CUSTOM_ROOM_ID_PATTERN.test(roomId);
}

export function sanitizeCreateRoomInput(raw: CreateRoomInput): {
  title: string;
  topic: string;
  description: string;
  category: Room['category'];
  language: string;
  rules: string[];
} | null {
  const title = clampField(raw.title, COMMUNITY_LIMITS.ROOM_TITLE_MAX);
  if (title.length < COMMUNITY_LIMITS.ROOM_TITLE_MIN) {
    return null;
  }
  const topic = clampField(
    raw.topic,
    COMMUNITY_LIMITS.ROOM_TOPIC_MAX,
    'Open voice & chat hangout — everyone welcome.',
  );
  const description = clampField(
    raw.description,
    COMMUNITY_LIMITS.ROOM_DESCRIPTION_MAX,
    topic,
  );
  const category = (COMMUNITY_LIMITS.ROOM_CATEGORIES as readonly string[]).includes(raw.category)
    ? raw.category
    : 'Hangout';
  const language = clampField(raw.language, COMMUNITY_LIMITS.ROOM_LANGUAGE_MAX, 'English');
  const defaultRules = [
    'Keep conversations respectful and friendly.',
    'Start muted and raise your hand when joining a busy voice call.',
  ];
  const cleanedRules = (raw.rules ?? [])
    .map((rule) => clampField(rule, COMMUNITY_LIMITS.ROOM_RULE_MAX))
    .filter(Boolean)
    .slice(0, COMMUNITY_LIMITS.ROOM_RULES_MAX);
  return {
    title,
    topic,
    description,
    category,
    language,
    rules: cleanedRules.length > 0 ? cleanedRules : defaultRules,
  };
}

export function mergeLiveRooms(
  seedRooms: Room[],
  liveRooms: FirestoreRoomRecord[],
): Room[] {
  const mappedLive: Room[] = [...liveRooms]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map((room) => ({
      id: room.id,
      title: room.title,
      topic: room.topic,
      description: room.description || room.topic,
      category: (COMMUNITY_LIMITS.ROOM_CATEGORIES as readonly string[]).includes(room.category)
        ? room.category
        : 'Hangout',
      language: room.language || 'English',
      hostUid: room.hostUid,
      hostName: room.hostName,
      hostInitials: room.hostInitials,
      hostColor: clampAvatarColor(room.hostColor),
      participantsCount: 1,
      rules:
        Array.isArray(room.rules) && room.rules.length > 0
          ? room.rules
          : ['Keep conversations respectful and friendly.'],
      messages: [],
    }));
  const seenIds = new Set(mappedLive.map((r) => r.id));
  return [...mappedLive, ...seedRooms.filter((r) => !seenIds.has(r.id))];
}

export function getDailyPollVoteDocId(
  uid: string,
  topicId: string = COMMUNITY_LIMITS.TOPIC_ID,
): string {
  return `${topicId}_${uid}`;
}

export function getCommunityMembershipDocId(communityId: string, uid: string): string {
  return `${communityId}_${uid}`;
}

export function formatRelativeTimestampMs(createdAtMs: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return 'Just now';
  const diffMinutes = Math.max(0, Math.floor((nowMs - createdAtMs) / 60_000));
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function mergeLiveDailyPollVotes(
  baseOptions: DailyPollOption[],
  liveVotes: FirestoreDailyPollVoteRecord[],
  selfUid?: string | null,
): { options: DailyPollOption[]; selfVoteOptionId: string | null } {
  const tallyByOption = new Map<string, number>();
  let selfVoteOptionId: string | null = null;

  for (const vote of liveVotes) {
    if (!isValidPollOptionId(vote.optionId)) continue;
    tallyByOption.set(vote.optionId, (tallyByOption.get(vote.optionId) ?? 0) + 1);
    if (selfUid && vote.voterUid === selfUid) {
      selfVoteOptionId = vote.optionId;
    }
  }

  // Merge live Firestore counts on top of the community base counts (avoiding double-count in HomeView)
  const options: DailyPollOption[] = baseOptions.map((opt) => ({
    ...opt,
    votes: opt.votes + (tallyByOption.get(opt.id) ?? 0),
  }));

  return { options, selfVoteOptionId };
}

export function mergeLiveDailyNotes(
  liveNotes: FirestoreDailyNoteRecord[],
  seedNotes: DailyPromptReply[],
  nowMs: number = Date.now(),
): DailyPromptReply[] {
  const sortedLive = [...liveNotes]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map<DailyPromptReply>((note) => ({
      id: note.id,
      authorName: note.authorName,
      authorInitials: note.authorInitials,
      avatarColor: clampAvatarColor(note.avatarColor),
      regionLabel: note.regionLabel,
      text: note.text,
      timestamp: formatRelativeTimestampMs(note.createdAtMs, nowMs),
    }));

  const seenIds = new Set(sortedLive.map((n) => n.id));
  const trailingSeeds = seedNotes.filter((n) => !seenIds.has(n.id));
  return [...sortedLive, ...trailingSeeds];
}

export function mergeCommunityMemberCounts(
  baseCommunities: Community[],
  liveMemberships: FirestoreCommunityMembershipRecord[],
  selfJoinedIds: string[],
  localFallbackJoinedIds: string[] = [],
): { communities: Community[]; joinedIds: string[] } {
  const counts = new Map<string, number>();
  for (const membership of liveMemberships) {
    if (!membership.active || !isValidCommunityId(membership.communityId)) continue;
    counts.set(membership.communityId, (counts.get(membership.communityId) ?? 0) + 1);
  }

  const joinedSet = new Set(selfJoinedIds.filter((id) => isValidCommunityId(id)));
  const fallbackSet = new Set(localFallbackJoinedIds);

  const communities = baseCommunities.map((community) => {
    const liveDelta = counts.get(community.id) ?? 0;
    const isSeedJoined = community.id === 'com-nepal';
    // Adjust relative to seed state so live Firestore counts reflect real joins cleanly
    const adjustment = liveDelta > 0 ? liveDelta : fallbackSet.has(community.id) && !isSeedJoined ? 1 : 0;
    return {
      ...community,
      memberCount: community.memberCount + adjustment,
    };
  });

  return {
    communities,
    joinedIds: Array.from(joinedSet),
  };
}

export function mergeRoomWithLiveMessages(
  baseRoom: Room,
  liveMessages: FirestoreRoomMessageRecord[],
  selfUid?: string | null,
  nowMs: number = Date.now(),
): Room {
  const sortedLive = [...liveMessages]
    .filter((m) => m.roomId === baseRoom.id)
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .map<RoomMessage>((msg) => ({
      id: msg.id,
      senderName: msg.senderName,
      senderInitials: msg.senderInitials,
      avatarColor: clampAvatarColor(msg.avatarColor),
      text: msg.text,
      timestamp: formatRelativeTimestampMs(msg.createdAtMs, nowMs),
      isSelf: Boolean(selfUid && msg.senderUid === selfUid),
    }));

  const seenIds = new Set(sortedLive.map((m) => m.id));
  const preservedSeeds = baseRoom.messages.filter((m) => !seenIds.has(m.id));
  return {
    ...baseRoom,
    messages: [...preservedSeeds, ...sortedLive],
  };
}

export function mergeLiveTwoTruths(
  liveCards: FirestoreTwoTruthsRecord[],
  seedCards: TwoTruthsItem[],
): TwoTruthsItem[] {
  const mappedLive: TwoTruthsItem[] = [...liveCards]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .filter((card) => Array.isArray(card.statements) && card.statements.length === 3)
    .map((card) => ({
      id: card.id,
      authorId: card.authorUid,
      authorName: card.authorName,
      authorInitials: card.authorInitials,
      avatarColor: clampAvatarColor(card.avatarColor),
      regionLabel: card.regionLabel,
      statements: [
        String(card.statements[0] || ''),
        String(card.statements[1] || ''),
        String(card.statements[2] || ''),
      ],
      lieIndex: card.lieIndex === 0 || card.lieIndex === 1 || card.lieIndex === 2 ? card.lieIndex : 0,
      explanation: card.explanation,
    }));

  const seenIds = new Set(mappedLive.map((c) => c.id));
  return [...mappedLive, ...seedCards.filter((c) => !seenIds.has(c.id))];
}

export function mapFirestoreSafetyReports(
  records: FirestoreSafetyReportRecord[],
  nowMs: number = Date.now(),
): SafetyReport[] {
  return [...records]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map((rep) => ({
      id: rep.id,
      targetType: rep.targetType,
      targetName: rep.targetName,
      reason: rep.reason,
      details: rep.details,
      createdAt: formatRelativeTimestampMs(rep.createdAtMs, nowMs),
    }));
}

export function sanitizeTwoTruthsStatements(
  statements: [string, string, string],
): [string, string, string] | null {
  const cleaned = statements.map((stmt) =>
    clampField(stmt, COMMUNITY_LIMITS.TWO_TRUTHS_STMT_MAX),
  ) as [string, string, string];
  if (cleaned.some((s) => s.length < COMMUNITY_LIMITS.TWO_TRUTHS_STMT_MIN)) {
    return null;
  }
  return cleaned;
}

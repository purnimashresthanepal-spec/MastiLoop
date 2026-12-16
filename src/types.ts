export type TabId = 'home' | 'explore' | 'play' | 'rooms' | 'inbox';

export type GameId = 'world-quiz' | 'draw-guess' | 'two-truths';

export type RegionFilter = 'Worldwide' | 'Nepal' | 'Nearby';

export type PrivacyLevel = 'everyone' | 'friends' | 'nobody';

export type MessageRequestSetting = 'requests' | 'friends';

export interface StreakState {
  current: number;
  best: number;
  lastActiveDate: string | null;
}

export interface AuthAccountInfo {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  providerId: string;
}

export interface UserProfile {
  uid?: string;
  username?: string;
  displayName: string;
  bio: string;
  country: string;
  language: string;
  interests: string[];
  avatarColor: string;
  avatarInitials: string;
  photoURL?: string;
  ageConfirmed: boolean;
  isOnline?: boolean;
  lastActiveAt?: string;
  joinDate?: string;
  friendsCount?: number;
  postsCount?: number;
  privacy: {
    discoverableBy: PrivacyLevel;
    messageRequests: MessageRequestSetting;
    callsAllowedFrom: PrivacyLevel;
    showActivityStatus: boolean;
  };
  badges: string[];
  gamesPlayed: number;
  dailyChallengeCompleted: boolean;
  streak: StreakState;
}

export interface Person {
  id: string;
  uid?: string;
  username?: string;
  name: string;
  initials: string;
  avatarColor: string;
  photoURL?: string;
  country?: string;
  regionLabel: string;
  regionGroup: 'Nepal' | 'Nearby' | 'Worldwide';
  language: string;
  interests: string[];
  intro: string;
  activityStatus?: string;
  isOnline?: boolean;
  isFriend: boolean;
  friendRequestSent?: boolean;
  favoriteGame: GameId;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export type RelationshipStatus = 'friend' | 'incoming_pending' | 'outgoing_pending' | 'none';

export interface FriendRequestItem {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromUsername: string;
  fromAvatarColor: string;
  fromInitials: string;
  fromPhotoURL?: string;
  fromRegion: string;
  fromLanguage: string;
  status: FriendRequestStatus;
}

export interface FriendshipRecord {
  id: string;
  uidA: string;
  uidB: string;
  users: [string, string];
}

export interface BlockedUserRecord {
  blockedUid: string;
  blockedName: string;
}

export interface GameCatalogItem {
  id: GameId;
  title: string;
  category: 'Quick Games' | 'Word & Drawing' | 'Quiz' | 'Party Games' | 'Culture';
  duration: string;
  players: string;
  voiceNote: string;
  description: string;
  imageUrl?: string;
  accentColor: 'purple' | 'coral' | 'aqua' | 'sunshine';
  playable: boolean;
}

export interface QuizQuestion {
  id: string;
  region: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  fact: string;
}

export interface TwoTruthsItem {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  avatarColor: string;
  regionLabel: string;
  statements: [string, string, string];
  lieIndex: 0 | 1 | 2;
  explanation: string;
}

export interface RoomMessage {
  id: string;
  senderName: string;
  senderInitials: string;
  avatarColor: string;
  text: string;
  timestamp: string;
  isSelf?: boolean;
}

export interface Room {
  id: string;
  title: string;
  topic: string;
  category: 'Culture' | 'Language Exchange' | 'Games' | 'Hangout';
  language: string;
  hostName: string;
  hostInitials: string;
  hostColor: string;
  participantsCount: number;
  rules: string[];
  description: string;
  isScheduled?: boolean;
  scheduledTime?: string;
  messages: RoomMessage[];
}

export interface ChatMessage {
  id: string;
  sender: 'self' | 'other';
  text: string;
  translatedText?: string;
  originalLanguage?: string;
  timestamp: string;
  reaction?: string;
  isVoiceNote?: boolean;
  voiceDuration?: string;
}

export interface Conversation {
  id: string;
  personId: string;
  personName: string;
  personInitials: string;
  avatarColor: string;
  personPhotoURL?: string;
  regionLabel: string;
  language: string;
  isRequest: boolean;
  awaitingRequestAccept?: boolean;
  requestNote?: string;
  lastMessagePreview?: string;
  unreadCount: number;
  lastActivityMinutes: number;
  messages: ChatMessage[];
}

export interface SafetyReport {
  id: string;
  targetType: 'person' | 'room' | 'message';
  targetName: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

export interface Community {
  id: string;
  name: string;
  region: string;
  category: string;
  memberCount: number;
  description: string;
  accentColor: string;
  linkedRoomId?: string;
}

export interface DailyPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface DailyPromptReply {
  id: string;
  authorName: string;
  authorInitials: string;
  avatarColor: string;
  regionLabel: string;
  text: string;
  timestamp: string;
}

export interface AppState {
  onboardingComplete: boolean;
  profile: UserProfile;
  people: Person[];
  communities: Community[];
  joinedCommunityIds: string[];
  dailyPollVoteId: string | null;
  dailyPromptReplies: DailyPromptReply[];
  rooms: Room[];
  conversations: Conversation[];
  blockedPersonIds: string[];
  reports: SafetyReport[];
  customTwoTruths: TwoTruthsItem[];
  joinedRoomIds: string[];
}

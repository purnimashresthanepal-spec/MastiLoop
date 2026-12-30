import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Film,
  Gamepad2,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import {
  DAILY_POLL_OPTIONS,
  INITIAL_APP_STATE,
  INITIAL_TWO_TRUTHS,
} from './data/seedData';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import type {
  AppState,
  AuthAccountInfo,
  BlockedUserRecord,
  Conversation,
  FriendRequestItem,
  FriendshipRecord,
  GameId,
  ImageStatus,
  Person,
  PostComment,
  PostVisibility,
  Room,
  SocialPost,
  StatusViewerEntry,
  TabId,
  ToastNotice,
  TwoTruthsItem,
  UserNotification,
  UserProfile,
} from './types';
import {
  deleteUserAccountData,
  fetchUserProfile,
  migrateStage1UserProfile,
  refreshCurrentAuthUser,
  registerWithEmailPassword,
  resendCurrentUserVerification,
  saveUserAccountAndProfile,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutFromFirebase,
  syncFriendsCountToFirestore,
  syncProgressToFirestore,
  toAuthAccountInfo,
  updatePresenceStatus,
} from './services/authProfileService';
import {
  acceptFriendRequestDoc,
  blockUserDoc,
  cancelFriendRequestDoc,
  fetchDiscoverableUsers,
  fetchMissingFriendProfiles,
  fetchUserDocByUid,
  rejectFriendRequestDoc,
  removeFriendshipDoc,
  sendFriendRequestToUser,
  subscribeToBlocks,
  subscribeToDiscoverableUsers,
  subscribeToFriendRequests,
  subscribeToFriendships,
  unblockUserDoc,
  type RemotePublicUserDoc,
} from './services/discoveryService';
import { declineDirectCall } from './services/callSignalingService';
import {
  acceptDirectThreadRequestInFirestore,
  deleteMessageForEveryoneInFirestore,
  deleteMessageForMeInFirestore,
  editDirectMessageInFirestore,
  ignoreDirectThreadRequestInFirestore,
  markDirectThreadReadInFirestore,
  reactToDirectMessageInFirestore,
  sendDirectMessageToFirestore,
  subscribeToDirectThreads,
  subscribeToThreadMessages,
} from './services/chatService';
import {
  castDailyPollVoteInFirestore,
  createRoomInFirestore,
  deleteRoomInFirestore,
  postDailyNoteToFirestore,
  publishTwoTruthsToFirestore,
  sendRoomMessageToFirestore,
  setCommunityMembershipInFirestore,
  submitSafetyReportToFirestore,
  subscribeToCommunityMemberships,
  subscribeToDailyNotes,
  subscribeToDailyPollVotes,
  subscribeToRoomMessages,
  subscribeToRooms,
  subscribeToSafetyReports,
  subscribeToTwoTruthsCards,
} from './services/communityService';
import {
  uploadChatVideoToStorage,
  uploadCompressedImageToStorage,
  type ProcessedImageResult,
} from './services/storageMediaService';
import {
  addPostCommentInFirestore,
  createImageStatusInFirestore,
  createSocialPostInFirestore,
  deleteImageStatusInFirestore,
  deletePostCommentInFirestore,
  deleteSocialPostInFirestore,
  fetchActiveStatusesFromFirestore,
  fetchSocialPostsPage,
  fetchStatusViewers,
  fetchUserLikedPostIds,
  recordStatusViewInFirestore,
  togglePostLikeInFirestore,
  updateSocialPostInFirestore,
} from './services/socialService';
import {
  appendThumbnailTagToCaption,
  buildMentionPostChatMessage,
  buildMentionStoryChatMessage,
  buildPostShareChatMessage,
  buildReelShareChatMessage,
  buildRepostCaption,
  buildRepostStoragePath,
  buildTextPostMedia,
  clampSocialText,
  extractThumbnailFromCaption,
  filterAndGroupActiveStatuses,
  filterAndSortPosts,
  getTextPostBackgroundId,
  isTextOnlyPost,
  isVideoPostMedia,
  SOCIAL_LIMITS,
  STATUS_LIFETIME_MS,
} from './utils/socialFeedLogic';
import { stopAmbientMusic } from './utils/ambientMusicPlayer';
import { stopExternalSongPreview } from './utils/musicSearch';
import {
  applyAccessibilitySettingsToDocument,
  loadUserAppSettings,
  subscribeUserAppSettings,
} from './utils/userSettings';
import { useCallSession, type CallMode } from './hooks/useCallSession';
import { createStarterStreak, recordDailyStreakActivity } from './utils/appLogic';
import { canCallRemotePerson, canStartDirectCall } from './utils/callLogic';
import {
  buildDraftConversationForPerson,
  getDirectThreadId,
  mergeFirestoreThreadsIntoConversations,
  type FirestoreDirectMessageDoc,
  type FirestoreDirectThreadDoc,
} from './utils/chatLogic';
import {
  mapFirestoreSafetyReports,
  mergeCommunityMemberCounts,
  mergeLiveDailyNotes,
  mergeLiveDailyPollVotes,
  mergeLiveRooms,
  mergeLiveTwoTruths,
  mergeRoomWithLiveMessages,
  sanitizeCreateRoomInput,
  type CreateRoomInput,
  type FirestoreCommunityMembershipRecord,
  type FirestoreDailyNoteRecord,
  type FirestoreDailyPollVoteRecord,
  type FirestoreRoomMessageRecord,
  type FirestoreRoomRecord,
  type FirestoreSafetyReportRecord,
  type FirestoreTwoTruthsRecord,
} from './utils/communityLogic';
import {
  mergeRemoteAndRequestPeople,
  splitFriendRequestsForUser,
} from './utils/discoveryLogic';
import {
  formatFirebaseErrorMessage,
  mergeAuthAndFirestoreProfile,
  needsStage2Migration,
} from './utils/profileSyncLogic';
import type { AuthViewMode } from './utils/authFormLogic';
import {
  BACK_GUARD_STATE_KEY,
  isBackGuardHistoryState,
  resolveBackNavigationAction,
  shouldMaintainBackGuard,
  type BackNavigationSnapshot,
} from './utils/backNavigation';
import { OrbitLogo } from './components/OrbitLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Avatar } from './components/Avatar';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { HomeView } from './components/HomeView';
import { ReelsView } from './components/social/ReelsView';
import { ExploreView } from './components/ExploreView';
import { PlayView } from './components/PlayView';
import { RoomsView } from './components/RoomsView';
import { InboxView } from './components/InboxView';
import { ProfileSafetyDrawer } from './components/ProfileSafetyDrawer';
import { SafetyReportModal } from './components/SafetyReportModal';
import { ToastStack } from './components/ToastStack';
import { AdminDashboard } from './components/admin/AdminDashboard';
import {
  fetchSystemSettings,
  recordRuntimeError,
  resolveAdminActor,
  submitSupportTicket,
} from './services/adminService';
import {
  shouldCelebrateDailyPollVote,
  shouldCelebrateDailyReply,
  shouldCelebrateQuizCompletion,
  shouldCelebrateTwoTruths,
  type ConfettiBurst,
  type ConfettiReason,
} from './utils/confettiLogic';
import {
  playConfettiSound,
  playPopSound,
  playReactionFeedback,
  playTapSound,
  startRingtoneLoop,
  triggerHaptic,
} from './utils/soundEffects';
import {
  closeIncomingCallNotification,
  closeMessageNotifications,
  setAppUnreadMessageBadge,
  showIncomingCallNotification,
  showMessageNotification,
  subscribeToSwCallActions,
  subscribeToSwIncomingCallPush,
  subscribeToSwMessageOpen,
  subscribeToSwUrlOpen,
} from './utils/callNotification';
import {
  isNativeAndroidPushSupported,
  sendServerWebPush,
  subscribeDeviceToWebPush,
} from './services/pushService';
import {
  hasMediaAccessForMode,
  markMediaAccessGranted,
} from './utils/mediaPermissions';
import { NotificationOptInBanner } from './components/NotificationOptInBanner';
import { ConfettiOverlay } from './components/ConfettiOverlay';
import { CallPermissionModal } from './components/calls/CallPermissionModal';
import { CallStageModal } from './components/calls/CallStageModal';
import { IncomingCallBanner } from './components/calls/IncomingCallBanner';
import { IncomingGameBanner } from './components/games/IncomingGameBanner';
import {
  areAllTrackedInvitesClosed,
  canInviteFriendToGame,
  getGameDisplayTitle,
  isGameSessionStale,
  pickPreferredActiveSession,
  type GameSessionRecord,
} from './utils/gameSessionLogic';
import {
  acceptGameSessionInFirestore,
  cancelUnusedInvitesInFirestore,
  createGameSessionInFirestore,
  declineGameSessionInFirestore,
  endGameSessionInFirestore,
  subscribeToGameSession,
  subscribeToUserGameSessions,
} from './services/gameSessionService';
import {
  createUserNotification,
  deleteUserNotification,
  fanoutNotificationsBatch,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToUserNotifications,
  type CreateNotificationInput,
} from './services/notificationService';
import {
  countUnreadNotifications,
  NOTIFICATION_LIMITS,
  resolveMentionedPeople,
} from './utils/notificationLogic';
import { NotificationsModal } from './components/social/NotificationsModal';

const STORAGE_KEY = 'mastiloop_state_v1';

const NAV_ITEMS: {
  id: TabId;
  label: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'reels', label: 'Reels', Icon: Film },
  { id: 'play', label: 'Play', Icon: Gamepad2 },
  { id: 'rooms', label: 'Rooms', Icon: Users },
  { id: 'inbox', label: 'Inbox', Icon: MessageCircle },
];

function isAutostartMode(): boolean {
  return (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1'
  );
}

function loadInitialState(): AppState {
  const autostart = isAutostartMode();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (parsed && parsed.profile && Array.isArray(parsed.people)) {
        const merged: AppState = {
          ...INITIAL_APP_STATE,
          ...parsed,
          profile: {
            ...INITIAL_APP_STATE.profile,
            ...parsed.profile,
            streak: parsed.profile.streak ?? createStarterStreak(),
          },
          communities: parsed.communities ?? INITIAL_APP_STATE.communities,
          joinedCommunityIds:
            parsed.joinedCommunityIds ?? INITIAL_APP_STATE.joinedCommunityIds,
          dailyPollVoteId: parsed.dailyPollVoteId ?? null,
          dailyPromptReplies:
            parsed.dailyPromptReplies ?? INITIAL_APP_STATE.dailyPromptReplies,
        };
        return autostart ? { ...merged, onboardingComplete: true } : merged;
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed state.
  }

  return autostart
    ? { ...INITIAL_APP_STATE, onboardingComplete: true }
    : INITIAL_APP_STATE;
}

export default function App() {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [authScreenOpen, setAuthScreenOpen] = useState<boolean>(
    () => !isAutostartMode() && !state.onboardingComplete,
  );
  const [authInitialMode, setAuthInitialMode] = useState<AuthViewMode>('login');
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [liveGameSessions, setLiveGameSessions] = useState<GameSessionRecord[]>([]);
  const [activeGameSessionId, setActiveGameSessionId] = useState<string | null>(null);
  const [directActiveSession, setDirectActiveSession] = useState<GameSessionRecord | null>(null);
  const [outgoingInviteSessionIds, setOutgoingInviteSessionIds] = useState<string[]>([]);
  const [activeFriendOpponent, setActiveFriendOpponent] = useState<Person | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [previewRoom, setPreviewRoom] = useState<Room | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [callExpanded, setCallExpanded] = useState(false);
  const [callMinimizeSignal, setCallMinimizeSignal] = useState(0);
  const [reportTarget, setReportTarget] = useState<{
    type: 'person' | 'room' | 'message' | 'post';
    id?: string;
    name: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthAccountInfo | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminMode, setAdminMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.pathname === '/admin' ||
      new URLSearchParams(window.location.search).get('admin') === '1'
    );
  });
  const [isStaffAccount, setIsStaffAccount] = useState(false);
  const [accountRestriction, setAccountRestriction] = useState<{
    status: 'suspended' | 'banned';
    reason?: string;
    untilMs?: number;
  } | null>(null);
  const [systemNotice, setSystemNotice] = useState<{
    banner: string;
    maintenance: boolean;
  } | null>(null);
  const [systemNoticeDismissed, setSystemNoticeDismissed] = useState(false);
  const [appealMessage, setAppealMessage] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealStatus, setAppealStatus] = useState<string | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<RemotePublicUserDoc[]>([]);
  const [loadingRemoteUsers, setLoadingRemoteUsers] = useState(false);
  const [remoteUsersError, setRemoteUsersError] = useState<string | null>(null);
  const [friendRequests, setFriendRequests] = useState<FriendRequestItem[]>([]);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendshipsLoaded, setFriendshipsLoaded] = useState(false);
  const [blockedRecords, setBlockedRecords] = useState<BlockedUserRecord[]>([]);
  const [liveThreads, setLiveThreads] = useState<FirestoreDirectThreadDoc[]>([]);
  const [liveMessagesByThread, setLiveMessagesByThread] = useState<
    Record<string, FirestoreDirectMessageDoc[]>
  >({});
  const [liveDraftConversations, setLiveDraftConversations] = useState<Conversation[]>([]);
  const [livePollVotes, setLivePollVotes] = useState<FirestoreDailyPollVoteRecord[]>([]);
  const [liveDailyNotes, setLiveDailyNotes] = useState<FirestoreDailyNoteRecord[]>([]);
  const [liveMemberships, setLiveMemberships] = useState<FirestoreCommunityMembershipRecord[]>([]);
  const [selfJoinedCommunityIds, setSelfJoinedCommunityIds] = useState<string[]>([]);
  const [liveRooms, setLiveRooms] = useState<FirestoreRoomRecord[]>([]);
  const [liveRoomMessagesByRoom, setLiveRoomMessagesByRoom] = useState<
    Record<string, FirestoreRoomMessageRecord[]>
  >({});
  const [liveTwoTruths, setLiveTwoTruths] = useState<FirestoreTwoTruthsRecord[]>([]);
  const [liveSafetyReports, setLiveSafetyReports] = useState<FirestoreSafetyReportRecord[]>([]);
  const [livePosts, setLivePosts] = useState<SocialPost[]>([]);
  const [liveLikedPostIds, setLiveLikedPostIds] = useState<string[]>([]);
  const [liveStatuses, setLiveStatuses] = useState<ImageStatus[]>([]);
  const [liveViewedStatusIds, setLiveViewedStatusIds] = useState<string[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<UserNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [openStoryAuthorUid, setOpenStoryAuthorUid] = useState<string | null>(null);
  const [focusPostTarget, setFocusPostTarget] = useState<{
    postId: string;
    openComments?: boolean;
    openLikes?: boolean;
  } | null>(null);
  const [focusReelTarget, setFocusReelTarget] = useState<{
    reelId: string;
    openComments?: boolean;
  } | null>(null);
  const [focusFriendRequests, setFocusFriendRequests] = useState(false);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);
  const [loadingLivePosts, setLoadingLivePosts] = useState(true);
  const [loadingMoreLivePosts, setLoadingMoreLivePosts] = useState(false);
  const [hasMoreLivePosts, setHasMoreLivePosts] = useState(false);
  const [livePostsCursor, setLivePostsCursor] = useState<QueryDocumentSnapshot | null>(null);
  const hasRemoteProfileDocRef = useRef(false);
  const syncedUsernameRef = useRef<string | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [confettiBurst, setConfettiBurst] = useState<ConfettiBurst | null>(null);
  const confettiSeqRef = useRef(0);
  const [pendingPermission, setPendingPermission] = useState<{
    channelId: string;
    callId?: string;
    title: string;
    mode: CallMode;
    kind: 'direct' | 'group';
    personId?: string;
    targetUid?: string;
    targetName?: string;
    targetInitials?: string;
    targetColor?: string;
    targetPhotoURL?: string;
    offerSdp?: string;
    isHost?: boolean;
    startMuted?: boolean;
    ringPeer?: boolean;
  } | null>(null);
  const handledCallParamRef = useRef(false);
  const handledConversationParamRef = useRef(false);
  const pendingSwCallActionRef = useRef<{
    action: 'answer' | 'decline' | 'open';
    callId: string;
    channelId?: string | null;
  } | null>(null);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    applyAccessibilitySettingsToDocument(loadUserAppSettings());
    return subscribeUserAppSettings((next) => {
      applyAccessibilitySettingsToDocument(next);
    });
  }, []);
  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const blockedRecordsRef = useRef<BlockedUserRecord[]>(blockedRecords);
  blockedRecordsRef.current = blockedRecords;
  const seenThreadSnapshotsRef = useRef<Map<
    string,
    { lastMessageAtMs: number; unread: number }
  > | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing modes.
    }
  }, [state]);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const triggerConfetti = useCallback((reason: ConfettiReason, label: string) => {
    confettiSeqRef.current += 1;
    playConfettiSound();
    setConfettiBurst({ id: confettiSeqRef.current, reason, label });
  }, []);

  const handleConfettiComplete = useCallback((burstId: number) => {
    setConfettiBurst((current) => (current?.id === burstId ? null : current));
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest('button');
      if (!button) return;
      if ((button as HTMLButtonElement).disabled) return;
      const mode = button.getAttribute('data-sound');
      if (mode === 'none' || mode === 'custom') return;
      playTapSound();
    };
    document.addEventListener('click', handleDocumentClick, true);
    return () => {
      document.removeEventListener('click', handleDocumentClick, true);
    };
  }, []);

  const verifiedAuthUser = authUser?.emailVerified ? authUser : null;

  const callSession = useCallSession(state.profile, verifiedAuthUser?.uid ?? null, showToast);
  const startCallRef = useRef(callSession.startCall);
  startCallRef.current = callSession.startCall;

  const startOrPromptCall = useCallback(
    (request: NonNullable<typeof pendingPermission>) => {
      void hasMediaAccessForMode(request.mode).then((granted) => {
        if (granted) {
          void startCallRef.current(request);
        } else {
          setPendingPermission(request);
        }
      });
    },
    [],
  );

  const syncVerifiedFirebaseAccount = useCallback(
    async (account: AuthAccountInfo) => {
      const remoteDoc = await fetchUserProfile(account.uid);
      if (remoteDoc) {
        const rawDoc = remoteDoc as Record<string, unknown>;
        const rawStatus = rawDoc.accountStatus;
        const rawReason = typeof rawDoc.moderationReason === 'string' ? rawDoc.moderationReason : undefined;
        const rawUntil = rawDoc.suspendedUntil;
        const untilMs =
          rawUntil && typeof (rawUntil as { toMillis?: unknown }).toMillis === 'function'
            ? (rawUntil as { toMillis: () => number }).toMillis()
            : typeof rawUntil === 'number'
              ? rawUntil
              : undefined;
        if (rawStatus === 'banned') {
          setAccountRestriction({ status: 'banned', reason: rawReason });
        } else if (rawStatus === 'suspended' && (!untilMs || untilMs > Date.now())) {
          setAccountRestriction({ status: 'suspended', reason: rawReason, untilMs });
        } else {
          setAccountRestriction(null);
        }
        hasRemoteProfileDocRef.current = true;
        let hydratedRemote = remoteDoc;
        const initialMerged = mergeAuthAndFirestoreProfile(
          stateRef.current.profile,
          account,
          remoteDoc,
        );
        syncedUsernameRef.current = initialMerged.username;
        setState((prev) => ({
          ...prev,
          onboardingComplete: true,
          profile: mergeAuthAndFirestoreProfile(prev.profile, account, remoteDoc),
        }));

        if (needsStage2Migration(remoteDoc)) {
          const migrated = await migrateStage1UserProfile(account, remoteDoc);
          hydratedRemote = { ...remoteDoc, ...migrated };
          const migratedProfile = mergeAuthAndFirestoreProfile(
            stateRef.current.profile,
            account,
            hydratedRemote,
          );
          syncedUsernameRef.current = migratedProfile.username;
          setState((prev) => ({
            ...prev,
            onboardingComplete: true,
            profile: mergeAuthAndFirestoreProfile(prev.profile, account, hydratedRemote),
          }));
        }
        void updatePresenceStatus(account.uid, true).catch(() => {});
      } else {
        hasRemoteProfileDocRef.current = false;
        const merged = mergeAuthAndFirestoreProfile(stateRef.current.profile, account, null);
        setState((prev) => ({
          ...prev,
          onboardingComplete: true,
          profile: mergeAuthAndFirestoreProfile(prev.profile, account, null),
        }));
        const savedUsername = await saveUserAccountAndProfile(account, merged, false);
        hasRemoteProfileDocRef.current = true;
        syncedUsernameRef.current = savedUsername;
        setState((prev) => ({
          ...prev,
          onboardingComplete: true,
          profile: {
            ...prev.profile,
            username: savedUsername,
            friendsCount: 0,
            postsCount: 0,
          },
        }));
        showToast('Account profile created and synced to Firebase.');
      }
      setAuthScreenOpen(false);
    },
    [showToast],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        hasRemoteProfileDocRef.current = false;
        syncedUsernameRef.current = undefined;
        setAuthUser(null);
        setIsStaffAccount(false);
        setAccountRestriction(null);
        setSystemNotice(null);
        setRemoteUsers([]);
        setFriendRequests([]);
        setFriendships([]);
        setFriendshipsLoaded(false);
        setBlockedRecords([]);
        setLiveThreads([]);
        setLiveMessagesByThread({});
        setLiveDraftConversations([]);
        setLivePollVotes([]);
        setLiveDailyNotes([]);
        setLiveMemberships([]);
        setSelfJoinedCommunityIds([]);
        setLiveRooms([]);
        setLiveRoomMessagesByRoom({});
        setLiveTwoTruths([]);
        setLiveSafetyReports([]);
        setLivePosts([]);
        setLiveLikedPostIds([]);
        setLiveStatuses([]);
        setLiveViewedStatusIds([]);
        setLivePostsCursor(null);
        setHasMoreLivePosts(false);
        setLoadingLivePosts(false);
        setAuthReady(true);
        return;
      }

      const account = toAuthAccountInfo(firebaseUser);
      setAuthUser(account);
      setAuthError(null);

      if (!account.emailVerified) {
        hasRemoteProfileDocRef.current = false;
        syncedUsernameRef.current = undefined;
        setRemoteUsers([]);
        setFriendRequests([]);
        setFriendships([]);
        setFriendshipsLoaded(false);
        setBlockedRecords([]);
        setLiveThreads([]);
        setLiveMessagesByThread({});
        setLiveDraftConversations([]);
        setLivePollVotes([]);
        setLiveDailyNotes([]);
        setLiveMemberships([]);
        setSelfJoinedCommunityIds([]);
        setLiveRooms([]);
        setLiveRoomMessagesByRoom({});
        setLiveTwoTruths([]);
        setLiveSafetyReports([]);
        setLivePosts([]);
        setLiveLikedPostIds([]);
        setLiveStatuses([]);
        setLiveViewedStatusIds([]);
        setLivePostsCursor(null);
        setHasMoreLivePosts(false);
        setLoadingLivePosts(false);
        setAuthScreenOpen(true);
        setAuthReady(true);
        return;
      }

      // Open the app and start live subscriptions immediately; sync profile in the background
      setAuthReady(true);

      try {
        await syncVerifiedFirebaseAccount(account);
      } catch (error) {
        const msg = formatFirebaseErrorMessage(error, 'Unable to sync profile to Firebase.');
        console.error(error);
        setAuthError(msg);
        showToast(msg, 'warning');
      }
    });

    return () => unsubscribe();
  }, [showToast, syncVerifiedFirebaseAccount]);

  const loadRemoteDirectory = useCallback(async () => {
    if (!verifiedAuthUser) return;
    setLoadingRemoteUsers(true);
    setRemoteUsersError(null);
    try {
      const users = await fetchDiscoverableUsers();
      setRemoteUsers(users);
    } catch (error) {
      const msg = formatFirebaseErrorMessage(error, 'Could not load global profiles.');
      setRemoteUsersError(msg);
    } finally {
      setLoadingRemoteUsers(false);
    }
  }, [verifiedAuthUser]);

  useEffect(() => {
    if (!authReady || !verifiedAuthUser) return;

    setLoadingRemoteUsers(true);
    setRemoteUsersError(null);

    const unsubUsers = subscribeToDiscoverableUsers(
      (users) => {
        setRemoteUsers(users);
        setLoadingRemoteUsers(false);
        setRemoteUsersError(null);
      },
      (error) => {
        const msg = formatFirebaseErrorMessage(error, 'Could not load global profiles.');
        setRemoteUsersError(msg);
        setLoadingRemoteUsers(false);
      },
    );

    const unsubRequests = subscribeToFriendRequests(verifiedAuthUser.uid, (reqs) => {
      setFriendRequests(reqs);
    });
    const unsubFriendships = subscribeToFriendships(verifiedAuthUser.uid, (records) => {
      setFriendships(records);
      setFriendshipsLoaded(true);
    });
    const unsubBlocks = subscribeToBlocks(verifiedAuthUser.uid, (blocks) => {
      setBlockedRecords(blocks);
    });
    seenNotificationIdsRef.current = null;
    const unsubNotifications = subscribeToUserNotifications(verifiedAuthUser.uid, (items) => {
      setLiveNotifications(items);
      const prevSeen = seenNotificationIdsRef.current;
      const nextSeen = new Set(items.map((n) => n.id));
      seenNotificationIdsRef.current = nextSeen;
      if (!prevSeen) return;
      const newestUnread = items.find((n) => !n.read && !prevSeen.has(n.id));
      if (newestUnread) {
        try {
          playPopSound();
        } catch {
          // Audio may be blocked prior to gesture
        }
        showToast(`${newestUnread.actorName} sent you a notification`, 'info');
      }
    });
    seenThreadSnapshotsRef.current = null;
    const unsubThreads = subscribeToDirectThreads(verifiedAuthUser.uid, (threads) => {
      setLiveThreads(threads);
      const selfUid = verifiedAuthUser.uid;
      const prevMap = seenThreadSnapshotsRef.current;
      const nextMap = new Map<string, { lastMessageAtMs: number; unread: number }>();

      for (const thread of threads) {
        const isSelfA = thread.uidA === selfUid;
        const unread = isSelfA ? thread.unreadForA : thread.unreadForB;
        const otherUid = isSelfA ? thread.uidB : thread.uidA;
        const senderName = isSelfA ? thread.uidBName : thread.uidAName;
        const senderPhotoURL = isSelfA ? thread.uidBPhotoURL : thread.uidAPhotoURL;

        nextMap.set(thread.id, {
          lastMessageAtMs: thread.lastMessageAtMs,
          unread,
        });

        if (!prevMap) continue;
        const prev = prevMap.get(thread.id);
        const isNewIncoming =
          Boolean(thread.lastMessageSenderUid) &&
          thread.lastMessageSenderUid !== selfUid &&
          unread > 0 &&
          (!prev || thread.lastMessageAtMs > prev.lastMessageAtMs || unread > prev.unread);
        if (!isNewIncoming) continue;

        if (blockedRecordsRef.current.some((b) => b.blockedUid === otherUid)) continue;

        const isViewingThisChat =
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          activeTabRef.current === 'inbox' &&
          activeConversationIdRef.current === thread.id;
        if (isViewingThisChat) continue;

        try {
          playPopSound();
        } catch {
          // Audio playback must never block OS message notification
        }
        void showMessageNotification({
          conversationId: thread.id,
          senderName: senderName || 'New message',
          senderPhotoURL,
          text: thread.lastMessageText,
        });
      }

      seenThreadSnapshotsRef.current = nextMap;
    });
    const unsubPollVotes = subscribeToDailyPollVotes(setLivePollVotes);
    const unsubDailyNotes = subscribeToDailyNotes(setLiveDailyNotes);
    const unsubMemberships = subscribeToCommunityMemberships(
      verifiedAuthUser.uid,
      (allMemberships, selfIds) => {
        setLiveMemberships(allMemberships);
        setSelfJoinedCommunityIds(selfIds);
      },
    );
    const unsubRooms = subscribeToRooms(setLiveRooms);
    const unsubTwoTruths = subscribeToTwoTruthsCards(setLiveTwoTruths);
    const unsubSafetyReports = subscribeToSafetyReports(
      verifiedAuthUser.uid,
      setLiveSafetyReports,
    );
    const unsubGameSessions = subscribeToUserGameSessions(
      verifiedAuthUser.uid,
      setLiveGameSessions,
    );

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      void subscribeDeviceToWebPush(verifiedAuthUser.uid).catch(() => {});
    }

    const handleVisibilitySync = () => {
      if (
        document.visibilityState === 'visible' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        void subscribeDeviceToWebPush(verifiedAuthUser.uid).catch(() => {});
      }
    };
    const handleSwPushSync = (event: MessageEvent) => {
      if (
        event.data?.type === 'PUSH_SUBSCRIPTION_CHANGED' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        void subscribeDeviceToWebPush(verifiedAuthUser.uid).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibilitySync);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwPushSync);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilitySync);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwPushSync);
      }
      unsubUsers();
      unsubRequests();
      unsubFriendships();
      unsubBlocks();
      unsubNotifications();
      unsubThreads();
      unsubPollVotes();
      unsubDailyNotes();
      unsubMemberships();
      unsubRooms();
      unsubTwoTruths();
      unsubSafetyReports();
      unsubGameSessions();
    };
  }, [authReady, verifiedAuthUser]);

  const activeLiveThread = verifiedAuthUser
    ? liveThreads.find((t) => t.id === activeConversationId) ?? null
    : null;
  const activeLiveThreadId = activeLiveThread?.id ?? null;

  useEffect(() => {
    if (!authReady || !verifiedAuthUser || !activeLiveThreadId) return;
    return subscribeToThreadMessages(activeLiveThreadId, (messages) => {
      setLiveMessagesByThread((prev) => ({
        ...prev,
        [activeLiveThreadId]: messages,
      }));
    });
  }, [authReady, verifiedAuthUser, activeLiveThreadId]);

  useEffect(() => {
    if (!authReady || !verifiedAuthUser || !activeRoomId) return;
    return subscribeToRoomMessages(activeRoomId, (messages) => {
      setLiveRoomMessagesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: messages,
      }));
    });
  }, [authReady, verifiedAuthUser, activeRoomId]);

  useEffect(() => {
    if (!authReady || !verifiedAuthUser || activeTab !== 'inbox' || !activeLiveThread) return;
    const unread =
      verifiedAuthUser.uid === activeLiveThread.uidA
        ? activeLiveThread.unreadForA
        : activeLiveThread.unreadForB;
    if (unread > 0) {
      void markDirectThreadReadInFirestore(
        activeLiveThread.id,
        verifiedAuthUser.uid,
        activeLiveThread.uidA,
      ).catch(() => {});
    }
  }, [authReady, verifiedAuthUser, activeTab, activeLiveThread]);

  useEffect(() => {
    if (!authReady || !verifiedAuthUser || !friendshipsLoaded) return;
    const friendUids = friendships.map((f) => (f.uidA === verifiedAuthUser.uid ? f.uidB : f.uidA));
    const requestCounterpartyUids = friendRequests
      .filter((r) => r.status === 'pending')
      .map((r) => (r.fromUid === verifiedAuthUser.uid ? r.toUid : r.fromUid));
    const targetUids = Array.from(new Set([...friendUids, ...requestCounterpartyUids]));
    const loadedSet = new Set(remoteUsers.map((u) => u.uid));
    const missing = targetUids.filter((uid) => !loadedSet.has(uid));
    if (missing.length > 0) {
      void fetchMissingFriendProfiles(targetUids, loadedSet)
        .then((extra) => {
          if (extra.length === 0) return;
          setRemoteUsers((prev) => {
            const byUid = new Map(prev.map((u) => [u.uid, u]));
            for (const item of extra) byUid.set(item.uid, item);
            return Array.from(byUid.values());
          });
        })
        .catch(() => {});
    }

    if (
      hasRemoteProfileDocRef.current &&
      friendUids.length !== (stateRef.current.profile.friendsCount ?? 0)
    ) {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, friendsCount: friendUids.length },
      }));
      void syncFriendsCountToFirestore(verifiedAuthUser.uid, friendUids.length).catch(() => {});
    }
  }, [authReady, verifiedAuthUser, friendRequests, friendships, friendshipsLoaded, remoteUsers]);

  useEffect(() => {
    if (!authReady || !verifiedAuthUser || typeof document === 'undefined') return;
    let lastOnlineState = document.visibilityState === 'visible';
    const handleVisibility = () => {
      if (!hasRemoteProfileDocRef.current) return;
      const nextOnline = document.visibilityState === 'visible';
      if (nextOnline === lastOnlineState) return;
      lastOnlineState = nextOnline;
      void updatePresenceStatus(verifiedAuthUser.uid, nextOnline).catch(() => {});
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authReady, verifiedAuthUser]);

  const syncProgressIfSignedIn = useCallback(
    (nextProfile: UserProfile) => {
      if (!verifiedAuthUser || !hasRemoteProfileDocRef.current) return;
      void syncProgressToFirestore(verifiedAuthUser.uid, nextProfile).catch((err) => {
        console.error(err);
      });
    },
    [verifiedAuthUser],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const account = await signInWithGoogle();
      if (account.emailVerified) {
        setAuthScreenOpen(false);
      }
      showToast(`Signed in as ${account.displayName || account.email || 'Google user'}.`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to sign in with Google right now.';
      setAuthError(message);
      showToast(message, 'warning');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleEmailSignIn = useCallback(
    async (email: string, password: string) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const account = await signInWithEmailPassword(email, password);
        setAuthUser(account);
        if (account.emailVerified) {
          setAuthScreenOpen(false);
          showToast(`Logged in as ${account.displayName || account.email}.`);
        } else {
          setAuthScreenOpen(true);
          showToast('Please verify your email address before continuing.', 'info');
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to log in right now.';
        setAuthError(message);
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const handleEmailSignUp = useCallback(
    async (email: string, password: string, displayName: string) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            displayName: displayName.trim() || prev.profile.displayName,
            ageConfirmed: true,
          },
        }));
        const result = await registerWithEmailPassword(email, password, displayName);
        setAuthUser(result.account);
        showToast(
          result.verificationSent
            ? 'Account created! Check your inbox for the verification link.'
            : 'Account created! Use Resend verification email to confirm your inbox.',
          'info',
        );
        return { verificationSent: result.verificationSent };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to create account right now.';
        setAuthError(message);
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const handleSendPasswordReset = useCallback(
    async (email: string) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await sendPasswordReset(email);
        showToast(`Password reset link sent to ${email}.`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to send reset email right now.';
        setAuthError(message);
        throw error;
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const handleResendVerification = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await resendCurrentUserVerification();
      showToast('Verification email sent. Check your inbox and spam folder.', 'info');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to send verification email right now.';
      setAuthError(message);
      showToast(message, 'warning');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleRefreshVerification = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const refreshed = await refreshCurrentAuthUser();
      if (!refreshed) {
        setAuthUser(null);
        setAuthInitialMode('login');
        setAuthScreenOpen(true);
        return;
      }
      setAuthUser(refreshed);
      if (refreshed.emailVerified) {
        await syncVerifiedFirebaseAccount(refreshed);
        showToast('Email verified! Welcome to MastiLoop.');
      } else {
        setAuthError(
          'Your email is not verified yet. Open the verification email link first, then click Continue.',
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to verify account status right now.';
      setAuthError(message);
    } finally {
      setAuthBusy(false);
    }
  }, [showToast, syncVerifiedFirebaseAccount]);

  const handleSignOut = useCallback(async () => {
    callSession.endCall(true);
    setPendingPermission(null);
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutFromFirebase(hasRemoteProfileDocRef.current ? authUser?.uid : undefined);
      hasRemoteProfileDocRef.current = false;
      syncedUsernameRef.current = undefined;
      setAuthUser(null);
      setRemoteUsers([]);
      setFriendRequests([]);
      setFriendships([]);
      setFriendshipsLoaded(false);
      setBlockedRecords([]);
      setLiveThreads([]);
      setLiveMessagesByThread({});
      setLiveDraftConversations([]);
      setLivePollVotes([]);
      setLiveDailyNotes([]);
      setLiveMemberships([]);
      setSelfJoinedCommunityIds([]);
      setLiveRooms([]);
      setLiveRoomMessagesByRoom({});
      setLiveTwoTruths([]);
      setLiveSafetyReports([]);
      setLivePosts([]);
      setLiveLikedPostIds([]);
      setLiveStatuses([]);
      setLiveViewedStatusIds([]);
      setLivePostsCursor(null);
      setHasMoreLivePosts(false);
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      setState(INITIAL_APP_STATE);
      setProfileOpen(false);
      setActiveTab('home');
      setActiveGame(null);
      setActiveRoomId(null);
      setActiveConversationId(null);
      setAuthInitialMode('login');
      setAuthScreenOpen(true);
      showToast('Logged out. You can log in with another account.', 'info');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to log out right now.';
      showToast(message, 'warning');
    } finally {
      setAuthBusy(false);
    }
  }, [authUser, callSession, showToast]);

  const handleOpenAuthPage = useCallback((mode: AuthViewMode = 'login') => {
    setAuthError(null);
    setProfileOpen(false);
    setAuthInitialMode(mode);
    setAuthScreenOpen(true);
  }, []);

  const handleContinueGuest = useCallback(() => {
    setAuthError(null);
    setAuthScreenOpen(false);
    setState((prev) => ({
      ...prev,
      onboardingComplete: true,
      profile: {
        ...prev.profile,
        uid: undefined,
      },
    }));
  }, []);

  useEffect(() => {
    if (!state.onboardingComplete || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const convParam = params.get('conversationId');
    const tabParam = params.get('tab');
    const roomIdParam = params.get('roomId');
    const reelParam = params.get('reel');
    const postParam = params.get('post');
    if (
      !handledConversationParamRef.current &&
      (convParam || tabParam === 'inbox' || tabParam === 'rooms' || roomIdParam || reelParam || postParam)
    ) {
      handledConversationParamRef.current = true;
      if (convParam || tabParam === 'inbox') {
        setActiveTab('inbox');
        if (convParam) {
          setActiveConversationId(convParam);
          closeMessageNotifications(convParam);
        }
      } else if (tabParam === 'rooms' || roomIdParam) {
        setActiveTab('rooms');
        if (roomIdParam) {
          setActiveRoomId(roomIdParam);
        }
      } else if (reelParam) {
        setActiveTab('reels');
      } else if (postParam) {
        setActiveTab('home');
      }
      params.delete('conversationId');
      params.delete('tab');
      params.delete('roomId');
      params.delete('reel');
      params.delete('post');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }

    const callActionParam = params.get('callAction');
    const callIdParam = params.get('callId');
    const channelIdParam = params.get('channelId');
    if (
      !pendingSwCallActionRef.current &&
      (callIdParam || channelIdParam) &&
      (callActionParam === 'answer' || callActionParam === 'decline' || callActionParam === 'open')
    ) {
      pendingSwCallActionRef.current = {
        action: callActionParam,
        callId: callIdParam || '',
        channelId: channelIdParam || null,
      };
      params.delete('callAction');
      params.delete('callId');
      params.delete('channelId');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }

    if (handledCallParamRef.current) {
      return;
    }
    const callParam = params.get('call');
    if (!callParam) return;

    if (callParam.startsWith('room:')) {
      const roomId = callParam.slice(5);
      const mergedRooms = verifiedAuthUser
        ? mergeLiveRooms(state.rooms, liveRooms)
        : state.rooms;
      const room = mergedRooms.find((r) => r.id === roomId);
      if (room) {
        handledCallParamRef.current = true;
        const selfUid = verifiedAuthUser?.uid ?? state.profile.uid;
        setActiveTab('rooms');
        setActiveRoomId(room.id);
        startOrPromptCall({
          channelId: callParam,
          title: room.title,
          mode: 'voice',
          kind: 'group',
          isHost: room.hostUid
            ? Boolean(selfUid && room.hostUid === selfUid)
            : room.hostName === state.profile.displayName,
          startMuted: true,
        });
      }
    } else if (callParam.startsWith('dm:')) {
      handledCallParamRef.current = true;
      const convId = callParam.slice(3);
      const conv = state.conversations.find((c) => c.id === convId);
      if (conv) {
        const eligibility = canStartDirectCall(
          conv,
          state.profile.privacy.callsAllowedFrom,
          state.blockedPersonIds.includes(conv.personId),
        );
        setActiveTab('inbox');
        setActiveConversationId(conv.id);
        if (eligibility.allowed) {
          startOrPromptCall({
            channelId: callParam,
            title: conv.personName,
            mode: 'voice',
            kind: 'direct',
            personId: conv.personId,
            ringPeer: false,
          });
        } else if (eligibility.reason) {
          showToast(eligibility.reason, 'warning');
        }
      }
    } else {
      handledCallParamRef.current = true;
    }
  }, [
    liveRooms,
    showToast,
    startOrPromptCall,
    state.blockedPersonIds,
    state.conversations,
    state.onboardingComplete,
    state.profile.privacy.callsAllowedFrom,
    state.profile.displayName,
    state.profile.uid,
    state.rooms,
    verifiedAuthUser,
  ]);

  const liveFriendUids = verifiedAuthUser
    ? friendships.map((f) => (f.uidA === verifiedAuthUser.uid ? f.uidB : f.uidA))
    : state.people.filter((p) => p.isFriend).map((p) => p.id);

  const liveSplitRequests = verifiedAuthUser
    ? splitFriendRequestsForUser(friendRequests, verifiedAuthUser.uid)
    : { incomingPending: [] as FriendRequestItem[], outgoingPending: [] as FriendRequestItem[] };

  const liveOutgoingUids = verifiedAuthUser
    ? liveSplitRequests.outgoingPending.map((r) => r.toUid)
    : state.people.filter((p) => p.friendRequestSent).map((p) => p.id);

  const effectiveBlockedIds = verifiedAuthUser
    ? blockedRecords.map((b) => b.blockedUid)
    : state.blockedPersonIds;

  const awaitingAuth = !authReady && !isAutostartMode();
  const hasSavedAccountProfile = Boolean(
    state.profile.uid && state.profile.uid !== 'local-self',
  );
  const hideSeedData =
    !isAutostartMode() &&
    (awaitingAuth || hasSavedAccountProfile || Boolean(verifiedAuthUser));

  const effectivePeople: Person[] = verifiedAuthUser
    ? mergeRemoteAndRequestPeople(
        remoteUsers,
        liveSplitRequests.incomingPending,
        new Set(liveFriendUids),
        new Set(liveOutgoingUids),
        verifiedAuthUser.uid,
      )
    : hideSeedData
      ? []
      : state.people;

  const effectiveConversations: Conversation[] = verifiedAuthUser
    ? mergeFirestoreThreadsIntoConversations({
        threads: liveThreads,
        messagesByThreadId: liveMessagesByThread,
        draftConversations: liveDraftConversations,
        people: effectivePeople,
        selfUid: verifiedAuthUser.uid,
        blockedIds: effectiveBlockedIds,
      })
    : hideSeedData
      ? []
      : state.conversations;

  const unreadTotal = effectiveConversations
    .filter((c) => !effectiveBlockedIds.includes(c.personId))
    .reduce((sum, c) => sum + c.unreadCount, 0);

  useEffect(() => {
    setAppUnreadMessageBadge(unreadTotal);
  }, [unreadTotal]);

  const selfLivePollVote = verifiedAuthUser
    ? livePollVotes.find((v) => v.voterUid === verifiedAuthUser.uid) ?? null
    : null;
  const effectiveDailyPollVoteId = verifiedAuthUser
    ? (selfLivePollVote?.optionId ?? null)
    : state.dailyPollVoteId;
  const effectiveDailyPollOptions = verifiedAuthUser
    ? mergeLiveDailyPollVotes(
        DAILY_POLL_OPTIONS,
        livePollVotes.filter((v) => v.voterUid !== verifiedAuthUser.uid),
        null,
      ).options
    : DAILY_POLL_OPTIONS;
  const effectiveDailyPromptReplies = verifiedAuthUser
    ? mergeLiveDailyNotes(liveDailyNotes, INITIAL_APP_STATE.dailyPromptReplies)
    : hideSeedData
      ? []
      : state.dailyPromptReplies;
  const communityMerge = verifiedAuthUser
    ? mergeCommunityMemberCounts(
        INITIAL_APP_STATE.communities,
        liveMemberships,
        selfJoinedCommunityIds,
      )
    : { communities: state.communities, joinedIds: state.joinedCommunityIds };
  const effectiveCommunities = communityMerge.communities;
  const effectiveJoinedCommunityIds = communityMerge.joinedIds;
  const mergedBaseRooms = verifiedAuthUser
    ? mergeLiveRooms(state.rooms, liveRooms)
    : state.rooms;
  const effectiveRooms = verifiedAuthUser
    ? mergedBaseRooms.map((room) =>
        mergeRoomWithLiveMessages(
          room,
          liveRoomMessagesByRoom[room.id] ?? [],
          verifiedAuthUser.uid,
        ),
      )
    : hideSeedData
      ? []
      : mergedBaseRooms;
  const effectiveTwoTruthsItems = verifiedAuthUser
    ? mergeLiveTwoTruths(liveTwoTruths, INITIAL_TWO_TRUTHS)
    : [...state.customTwoTruths, ...INITIAL_TWO_TRUTHS];
  const effectiveReports = verifiedAuthUser
    ? mapFirestoreSafetyReports(liveSafetyReports)
    : state.reports;

  const liveFriendKey = liveFriendUids.join(',');
  const blockedKey = effectiveBlockedIds.join(',');

  useEffect(() => {
    if (!authReady || !verifiedAuthUser) return;
    let active = true;
    const friendList = liveFriendKey ? liveFriendKey.split(',') : [];
    const blockedList = blockedKey ? blockedKey.split(',') : [];

    setLoadingLivePosts(true);
    void fetchSocialPostsPage({
      selfUid: verifiedAuthUser.uid,
      friendUids: friendList,
      blockedIds: blockedList,
    })
      .then(async (res) => {
        if (!active) return;
        setLivePosts(res.posts);
        setLivePostsCursor(res.publicCursor);
        setHasMoreLivePosts(res.hasMorePublic);
        const liked = await fetchUserLikedPostIds(
          verifiedAuthUser.uid,
          res.posts.map((p) => p.id),
        );
        if (active) setLiveLikedPostIds(liked);
      })
      .catch((error) => {
        console.error(error);
      })
      .finally(() => {
        if (active) setLoadingLivePosts(false);
      });

    void fetchActiveStatusesFromFirestore({
      selfUid: verifiedAuthUser.uid,
      friendUids: friendList,
    })
      .then((statuses) => {
        if (active) setLiveStatuses(statuses);
      })
      .catch((error) => {
        console.error(error);
      });

    return () => {
      active = false;
    };
  }, [authReady, blockedKey, liveFriendKey, verifiedAuthUser]);

  const effectiveSocialPosts = verifiedAuthUser
    ? filterAndSortPosts(livePosts, {
        selfUid: verifiedAuthUser.uid,
        friendUids: liveFriendUids,
        blockedIds: effectiveBlockedIds,
      })
    : hideSeedData
      ? []
      : filterAndSortPosts(state.socialPosts ?? [], {
          selfUid: 'local-self',
          friendUids: liveFriendUids,
          blockedIds: effectiveBlockedIds,
        });

  const effectiveLikedPostIds = verifiedAuthUser
    ? liveLikedPostIds
    : hideSeedData
      ? []
      : state.likedPostIds ?? [];

  const effectiveStatusGroups = filterAndGroupActiveStatuses(
    verifiedAuthUser ? liveStatuses : hideSeedData ? [] : state.socialStatuses ?? [],
    {
      selfUid: verifiedAuthUser?.uid ?? 'local-self',
      friendUids: liveFriendUids,
      blockedIds: effectiveBlockedIds,
      viewedStatusIds: new Set(
        verifiedAuthUser ? liveViewedStatusIds : hideSeedData ? [] : state.viewedStatusIds ?? [],
      ),
    },
  );

  const handleOnboardingComplete = (profile: UserProfile, initialTab?: TabId) => {
    const mergedProfile = verifiedAuthUser
      ? mergeAuthAndFirestoreProfile(profile, verifiedAuthUser, null)
      : profile;
    setState((prev) => ({
      ...prev,
      onboardingComplete: true,
      profile: mergedProfile,
    }));
    setActiveTab(initialTab ?? 'home');
    setActiveGame(null);
    if (verifiedAuthUser) {
      void saveUserAccountAndProfile(
        verifiedAuthUser,
        mergedProfile,
        hasRemoteProfileDocRef.current,
        syncedUsernameRef.current,
      )
        .then((savedUsername) => {
          hasRemoteProfileDocRef.current = true;
          syncedUsernameRef.current = savedUsername;
          setState((prev) => ({
            ...prev,
            profile: { ...prev.profile, username: savedUsername },
          }));
        })
        .catch((error) => {
          console.error(error);
          showToast('Signed in, but cloud profile sync failed. Please try saving in Profile.', 'warning');
        });
    }
    showToast(`Welcome to MastiLoop, ${mergedProfile.displayName}!`);
  };

  const handleVoteDailyPoll = (optionId: string) => {
    const shouldCelebrate = shouldCelebrateDailyPollVote(effectiveDailyPollVoteId);
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    const nextProfile: UserProfile = {
      ...state.profile,
      dailyChallengeCompleted: true,
      streak: streakPreview.streak,
    };
    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        dailyPollVoteId: verifiedAuthUser ? prev.dailyPollVoteId : optionId,
        profile: {
          ...prev.profile,
          dailyChallengeCompleted: true,
          streak: nextStreak,
        },
      };
    });
    if (verifiedAuthUser) {
      void castDailyPollVoteInFirestore(verifiedAuthUser.uid, optionId).catch((error) => {
        showToast(formatFirebaseErrorMessage(error, 'Unable to save poll vote.'), 'warning');
      });
    }
    syncProgressIfSignedIn(nextProfile);
    if (shouldCelebrate) {
      triggerConfetti('daily-challenge', 'Daily challenge complete');
    }
    showToast(
      streakPreview.incremented
        ? `Vote shared! ${streakPreview.streak.current}-day streak active today.`
        : 'Vote shared with today’s table!',
    );
  };

  const handleSubmitDailyReply = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const shouldCelebrate = shouldCelebrateDailyReply(state.profile.dailyChallengeCompleted);
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    const nextProfile: UserProfile = {
      ...state.profile,
      dailyChallengeCompleted: true,
      streak: streakPreview.streak,
    };
    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          dailyChallengeCompleted: true,
          streak: nextStreak,
        },
        dailyPromptReplies: verifiedAuthUser
          ? prev.dailyPromptReplies
          : [
              {
                id: `dr-${Date.now()}`,
                authorName: prev.profile.displayName,
                authorInitials: prev.profile.avatarInitials,
                avatarColor: prev.profile.avatarColor,
                regionLabel: prev.profile.country,
                text: trimmed,
                timestamp: 'Just now',
              },
              ...prev.dailyPromptReplies,
            ],
      };
    });
    if (verifiedAuthUser) {
      void postDailyNoteToFirestore(verifiedAuthUser.uid, state.profile, trimmed).catch((error) => {
        showToast(formatFirebaseErrorMessage(error, 'Unable to share daily note.'), 'warning');
      });
    }
    syncProgressIfSignedIn(nextProfile);
    if (shouldCelebrate) {
      triggerConfetti('daily-challenge', 'Daily challenge complete');
    }
    showToast(
      streakPreview.incremented
        ? `Your note is live — ${streakPreview.streak.current}-day streak saved!`
        : 'Your note is live in the circle!',
    );
  };

  const handleToggleJoinCommunity = (communityId: string) => {
    const alreadyJoined = effectiveJoinedCommunityIds.includes(communityId);
    if (verifiedAuthUser) {
      void setCommunityMembershipInFirestore(
        verifiedAuthUser.uid,
        communityId,
        !alreadyJoined,
      )
        .then(() => {
          showToast(alreadyJoined ? 'Left community circle.' : 'Joined community circle!');
        })
        .catch((error) => {
          showToast(
            formatFirebaseErrorMessage(error, 'Unable to update community membership.'),
            'warning',
          );
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      joinedCommunityIds: alreadyJoined
        ? prev.joinedCommunityIds.filter((id) => id !== communityId)
        : [...prev.joinedCommunityIds, communityId],
    }));
    showToast(alreadyJoined ? 'Left community circle.' : 'Joined community circle!');
  };

  const handleOpenCommunityRoom = (roomId: string) => {
    const room = effectiveRooms.find((r) => r.id === roomId) ?? null;
    setActiveTab('rooms');
    setPreviewRoom(room);
  };

  const handleNavigate = (tab: TabId) => {
    setActiveTab(tab);
    if (tab !== 'play') setActiveGame(null);
    if (tab !== 'rooms') {
      setActiveRoomId(null);
      if (callSession.activeCall?.kind === 'group') {
        callSession.endCall(true);
      }
    }
  };

  const handleStartGame = (gameId: GameId) => {
    setActiveTab('play');
    setActiveGame(gameId);
  };

  const handleSendFriendRequest = (personId: string) => {
    if (verifiedAuthUser) {
      const target = remoteUsers.find((u) => u.uid === personId);
      const personPayload: Pick<Person, 'id' | 'uid'> = {
        id: personId,
        uid: target?.uid ?? personId,
      };
      void sendFriendRequestToUser(verifiedAuthUser.uid, state.profile, personPayload)
        .then(() => {
          showToast('Friend request sent!');
          const recipientUid = target?.uid ?? personId;
          if (recipientUid && recipientUid !== verifiedAuthUser.uid) {
            void createUserNotification({
              recipientUid,
              actorUid: verifiedAuthUser.uid,
              actorName: state.profile.displayName,
              actorUsername: state.profile.username,
              actorInitials: state.profile.avatarInitials,
              actorColor: state.profile.avatarColor,
              actorPhotoURL: state.profile.photoURL,
              type: 'friend_request',
              targetId: verifiedAuthUser.uid,
              snippet: '',
            });
          }
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Unable to send friend request.');
          showToast(msg, 'warning');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, friendRequestSent: true } : p,
      ),
    }));
    showToast('Request sent. You’ll see an update if they accept.');
  };

  const handleAcceptFriendRequest = (req: FriendRequestItem) => {
    void acceptFriendRequestDoc(req)
      .then(() => {
        showToast(`You and ${req.fromName} are now friends!`);
        if (verifiedAuthUser && req.fromUid && req.fromUid !== verifiedAuthUser.uid) {
          void createUserNotification({
            recipientUid: req.fromUid,
            actorUid: verifiedAuthUser.uid,
            actorName: state.profile.displayName,
            actorUsername: state.profile.username,
            actorInitials: state.profile.avatarInitials,
            actorColor: state.profile.avatarColor,
            actorPhotoURL: state.profile.photoURL,
            type: 'friend_accept',
            targetId: verifiedAuthUser.uid,
            snippet: '',
          });
        }
      })
      .catch((error) => {
        const msg = formatFirebaseErrorMessage(error, 'Could not accept friend request.');
        showToast(msg, 'warning');
      });
  };

  const handleRejectFriendRequest = (requestId: string) => {
    void rejectFriendRequestDoc(requestId)
      .then(() => {
        showToast('Friend request declined.', 'info');
      })
      .catch(() => {
        showToast('Unable to update friend request.', 'warning');
      });
  };

  const handleCancelFriendRequest = (requestId: string) => {
    void cancelFriendRequestDoc(requestId)
      .then(() => {
        showToast('Friend request cancelled.', 'info');
      })
      .catch(() => {
        showToast('Unable to cancel request.', 'warning');
      });
  };

  const handleRemoveFriend = (person: Person) => {
    const targetUid = person.uid || person.id;
    if (verifiedAuthUser) {
      const matchingReqIds = friendRequests
        .filter(
          (r) =>
            (r.fromUid === verifiedAuthUser.uid && r.toUid === targetUid) ||
            (r.toUid === verifiedAuthUser.uid && r.fromUid === targetUid),
        )
        .map((r) => r.id);
      void removeFriendshipDoc(verifiedAuthUser.uid, targetUid, matchingReqIds)
        .then(() => {
          showToast(`Removed ${person.name} from your friends.`, 'info');
        })
        .catch(() => {
          showToast('Unable to remove friend right now.', 'warning');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === person.id ? { ...p, isFriend: false, friendRequestSent: false } : p,
      ),
    }));
    showToast(`Removed ${person.name} from your friends.`, 'info');
  };

  // Subscribe directly to the active game session doc so real-time updates never drop out
  useEffect(() => {
    if (!verifiedAuthUser || !activeGameSessionId) {
      setDirectActiveSession(null);
      return;
    }
    return subscribeToGameSession(activeGameSessionId, (session) => {
      setDirectActiveSession(session);
    });
  }, [verifiedAuthUser, activeGameSessionId]);

  // Multi-friend invite handoff: switch immediately to whichever friend accepts first
  useEffect(() => {
    if (!verifiedAuthUser || outgoingInviteSessionIds.length === 0) return;

    const preferredActive = pickPreferredActiveSession(
      liveGameSessions,
      outgoingInviteSessionIds,
    );
    if (preferredActive) {
      const remainingIds = outgoingInviteSessionIds.filter((id) => id !== preferredActive.id);
      if (remainingIds.length > 0) {
        void cancelUnusedInvitesInFirestore(remainingIds, verifiedAuthUser.uid).catch(() => {});
      }
      setOutgoingInviteSessionIds([]);
      setActiveGameSessionId(preferredActive.id);
      setDirectActiveSession(preferredActive);
      setActiveGame(preferredActive.gameId);
      setActiveTab('play');
      const joinedOpponent =
        liveGameSessions.find((s) => s.id === preferredActive.id)?.guestName ||
        preferredActive.guestName;
      showToast(`${joinedOpponent} joined — game starting!`);
      return;
    }

    if (areAllTrackedInvitesClosed(liveGameSessions, outgoingInviteSessionIds)) {
      setOutgoingInviteSessionIds([]);
    }
  }, [verifiedAuthUser, liveGameSessions, outgoingInviteSessionIds]);

  const activeGameSession =
    verifiedAuthUser && activeGameSessionId
      ? (directActiveSession && directActiveSession.id === activeGameSessionId
          ? directActiveSession
          : liveGameSessions.find((s) => s.id === activeGameSessionId)) ?? null
      : null;

  const invitedGameSessions =
    verifiedAuthUser && outgoingInviteSessionIds.length > 0
      ? outgoingInviteSessionIds
          .map((id) => liveGameSessions.find((s) => s.id === id))
          .filter((s): s is GameSessionRecord => Boolean(s))
      : [];

  const pendingGameInvites = verifiedAuthUser
    ? liveGameSessions.filter(
        (s) =>
          s.status === 'invited' &&
          s.guestUid === verifiedAuthUser.uid &&
          !isGameSessionStale(s),
      )
    : [];

  const incomingGameInvite = pendingGameInvites[0] ?? null;

  const handleExitGameArena = () => {
    if (verifiedAuthUser) {
      const currentSession = activeGameSession;
      if (
        activeGameSessionId &&
        (!currentSession ||
          currentSession.status === 'invited' ||
          currentSession.status === 'active')
      ) {
        void endGameSessionInFirestore(activeGameSessionId, verifiedAuthUser.uid).catch(() => {});
      }
      const otherInvites = outgoingInviteSessionIds.filter((id) => id !== activeGameSessionId);
      if (otherInvites.length > 0) {
        void cancelUnusedInvitesInFirestore(otherInvites, verifiedAuthUser.uid).catch(() => {});
      }
    }
    setOutgoingInviteSessionIds([]);
    setDirectActiveSession(null);
    setActiveGameSessionId(null);
    setActiveFriendOpponent(null);
    setActiveGame(null);
  };

  const handlePlayGameSolo = () => {
    if (verifiedAuthUser) {
      if (
        activeGameSessionId &&
        activeGameSession &&
        activeGameSession.status === 'invited'
      ) {
        void endGameSessionInFirestore(activeGameSessionId, verifiedAuthUser.uid).catch(() => {});
      }
      const otherInvites = outgoingInviteSessionIds.filter((id) => id !== activeGameSessionId);
      if (otherInvites.length > 0) {
        void cancelUnusedInvitesInFirestore(otherInvites, verifiedAuthUser.uid).catch(() => {});
      }
    }
    setOutgoingInviteSessionIds([]);
    setDirectActiveSession(null);
    setActiveGameSessionId(null);
    setActiveFriendOpponent(null);
  };

  // Unified in-app Back button guard (Android hardware back / swipe back / browser Back)
  const backSnapshotRef = useRef<BackNavigationSnapshot>({
    callExpanded: false,
    hasReportTarget: false,
    hasPendingPermission: false,
    profileOpen: false,
    hasPreviewRoom: false,
    activeGame: null,
    activeRoomId: null,
    activeConversationId: null,
    activeTab: 'home',
  });
  const backHandlersRef = useRef({
    minimizeCall: () => {},
    closeReport: () => {},
    closePermission: () => {},
    closeProfile: () => {},
    closePreviewRoom: () => {},
    closeGame: () => {},
    closeRoom: () => {},
    closeConversation: () => {},
    goHome: () => {},
  });

  backSnapshotRef.current = {
    callExpanded: callSession.activeCall?.kind === 'direct' && callExpanded,
    hasReportTarget: Boolean(reportTarget),
    hasPendingPermission: Boolean(pendingPermission),
    profileOpen,
    hasPreviewRoom: Boolean(previewRoom),
    activeGame,
    activeRoomId,
    activeConversationId,
    activeTab,
  };

  backHandlersRef.current = {
    minimizeCall: () => setCallMinimizeSignal((n) => n + 1),
    closeReport: () => setReportTarget(null),
    closePermission: () => {
      if (pendingPermission?.callId && pendingPermission.offerSdp && verifiedAuthUser) {
        void declineDirectCall(pendingPermission.callId, verifiedAuthUser.uid);
      }
      setPendingPermission(null);
    },
    closeProfile: () => setProfileOpen(false),
    closePreviewRoom: () => setPreviewRoom(null),
    closeGame: handleExitGameArena,
    closeRoom: () => {
      setActiveRoomId(null);
      if (callSession.activeCall?.kind === 'group') {
        callSession.endCall(true);
      }
    },
    closeConversation: () => setActiveConversationId(null),
    goHome: () => handleNavigate('home'),
  };

  const [backPopTick, setBackPopTick] = useState(0);
  const needsBackGuard = shouldMaintainBackGuard(backSnapshotRef.current);

  useEffect(() => {
    if (typeof window === 'undefined' || !needsBackGuard) return;
    if (!isBackGuardHistoryState(window.history.state)) {
      window.history.pushState({ [BACK_GUARD_STATE_KEY]: true }, '');
    }
  }, [needsBackGuard, backPopTick]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const action = resolveBackNavigationAction(backSnapshotRef.current);
      if (action === 'none') return;
      const handlers = backHandlersRef.current;
      switch (action) {
        case 'minimize-call':
          handlers.minimizeCall();
          break;
        case 'close-report':
          handlers.closeReport();
          break;
        case 'close-permission':
          handlers.closePermission();
          break;
        case 'close-profile':
          handlers.closeProfile();
          break;
        case 'close-preview-room':
          handlers.closePreviewRoom();
          break;
        case 'close-game':
          handlers.closeGame();
          break;
        case 'close-room':
          handlers.closeRoom();
          break;
        case 'close-conversation':
          handlers.closeConversation();
          break;
        case 'go-home':
          handlers.goHome();
          break;
      }
      // Re-arm the sentinel after React updates so consecutive Back presses stay inside the app
      setBackPopTick((n) => n + 1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Global safety net: pause ALL videos, audio elements, and music previews whenever the app is minimized/hidden
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const pauseAllMedia = () => {
      try {
        document.querySelectorAll('video, audio').forEach((el) => {
          const media = el as HTMLMediaElement;
          if (!media.paused) {
            media.pause();
          }
        });
      } catch {
        // Ignore media teardown errors
      }
      stopAmbientMusic();
      stopExternalSongPreview();
    };
    const handleVisibility = () => {
      if (document.hidden) {
        pauseAllMedia();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', pauseAllMedia);
    document.addEventListener('freeze', pauseAllMedia);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', pauseAllMedia);
      document.removeEventListener('freeze', pauseAllMedia);
    };
  }, []);

  const handleAcceptGameInvite = (session: GameSessionRecord) => {
    if (!verifiedAuthUser) return;
    void acceptGameSessionInFirestore(session.id)
      .then(() => {
        setOutgoingInviteSessionIds([]);
        setDirectActiveSession({ ...session, status: 'active' });
        setActiveGameSessionId(session.id);
        setActiveGame(session.gameId);
        setActiveTab('play');
        showToast(`Joined ${session.hostName} in ${getGameDisplayTitle(session.gameId)}!`);
      })
      .catch((error) => {
        const msg = formatFirebaseErrorMessage(error, 'Could not join game invite.');
        showToast(msg, 'warning');
      });
  };

  const handleDeclineGameInvite = (session: GameSessionRecord) => {
    if (!verifiedAuthUser) return;
    void declineGameSessionInFirestore(session.id, verifiedAuthUser.uid)
      .then(() => {
        showToast(`Declined invite from ${session.hostName}.`, 'info');
      })
      .catch(() => {
        showToast('Unable to decline game invite right now.', 'warning');
      });
  };

  const handleInviteToGame = (person: Person, gameId: GameId) => {
    const targetUid = person.uid || person.id;
    const isFriend = Boolean(person.isFriend) || liveFriendUids.includes(targetUid);
    const isBlocked = effectiveBlockedIds.includes(targetUid);
    const eligibility = canInviteFriendToGame({
      personName: person.name,
      isFriend,
      isBlocked,
    });
    if (!eligibility.allowed) {
      showToast(
        eligibility.reason || 'Add this person as a friend first to play together.',
        'warning',
      );
      return;
    }

    if (verifiedAuthUser) {
      void createGameSessionInFirestore({
        gameId,
        hostUid: verifiedAuthUser.uid,
        hostName: state.profile.displayName,
        hostInitials: state.profile.avatarInitials,
        hostColor: state.profile.avatarColor,
        hostPhotoURL: state.profile.photoURL,
        guestUid: targetUid,
        guestName: person.name,
        guestInitials: person.initials,
        guestColor: person.avatarColor,
        guestPhotoURL: person.photoURL,
      })
        .then((created) => {
          setOutgoingInviteSessionIds([created.id]);
          setDirectActiveSession(created);
          setActiveGameSessionId(created.id);
          setActiveFriendOpponent(person);
          setActiveGame(gameId);
          setActiveTab('play');
          showToast(
            `Invited ${person.name} to ${getGameDisplayTitle(gameId)} — waiting for them to join!`,
          );
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(
            error,
            `Could not invite ${person.name}. Make sure you are connected friends.`,
          );
          showToast(msg, 'warning');
        });
      return;
    }

    setActiveFriendOpponent(person);
    handleStartGame(gameId);
    showToast(`Started ${getGameDisplayTitle(gameId)} with ${person.name}!`);
  };

  const handleInviteMultipleToGame = (persons: Person[], gameId: GameId) => {
    const eligible = persons.filter((person) => {
      const targetUid = person.uid || person.id;
      const isFriend = Boolean(person.isFriend) || liveFriendUids.includes(targetUid);
      const isBlocked = effectiveBlockedIds.includes(targetUid);
      return canInviteFriendToGame({
        personName: person.name,
        isFriend,
        isBlocked,
      }).allowed;
    });

    if (eligible.length === 0) {
      showToast('Select connected friends first to send game invites.', 'warning');
      return;
    }

    if (eligible.length === 1) {
      handleInviteToGame(eligible[0], gameId);
      return;
    }

    if (verifiedAuthUser) {
      void Promise.allSettled(
        eligible.map((person) => {
          const targetUid = person.uid || person.id;
          return createGameSessionInFirestore({
            gameId,
            hostUid: verifiedAuthUser.uid,
            hostName: state.profile.displayName,
            hostInitials: state.profile.avatarInitials,
            hostColor: state.profile.avatarColor,
            hostPhotoURL: state.profile.photoURL,
            guestUid: targetUid,
            guestName: person.name,
            guestInitials: person.initials,
            guestColor: person.avatarColor,
            guestPhotoURL: person.photoURL,
          });
        }),
      ).then((results) => {
        const fulfilled = results.filter(
          (r): r is PromiseFulfilledResult<GameSessionRecord> => r.status === 'fulfilled',
        );
        if (fulfilled.length === 0) {
          showToast(
            'Could not send game invites right now. Make sure you are connected friends.',
            'warning',
          );
          return;
        }
        const firstSession = fulfilled[0].value;
        const firstFriend =
          eligible.find((p) => (p.uid || p.id) === firstSession.guestUid) || eligible[0];
        const allCreatedIds = fulfilled.map((r) => r.value.id);
        setOutgoingInviteSessionIds(allCreatedIds);
        setDirectActiveSession(firstSession);
        setActiveGameSessionId(firstSession.id);
        setActiveFriendOpponent(firstFriend);
        setActiveGame(gameId);
        setActiveTab('play');
        showToast(
          `Invited ${fulfilled.length} friends to ${getGameDisplayTitle(gameId)} — waiting for them to join!`,
        );
      });
      return;
    }

    setActiveFriendOpponent(eligible[0]);
    handleStartGame(gameId);
    showToast(
      `Invited ${eligible.length} friends to ${getGameDisplayTitle(gameId)}!`,
    );
  };

  const handleRematchGame = () => {
    if (!verifiedAuthUser || !activeGameSession) return;
    const isHost = activeGameSession.hostUid === verifiedAuthUser.uid;
    const oppUid = isHost ? activeGameSession.guestUid : activeGameSession.hostUid;
    const oppName = isHost ? activeGameSession.guestName : activeGameSession.hostName;
    const oppInitials = isHost ? activeGameSession.guestInitials : activeGameSession.hostInitials;
    const oppColor = isHost ? activeGameSession.guestColor : activeGameSession.hostColor;
    const oppPhotoURL = isHost ? activeGameSession.guestPhotoURL : activeGameSession.hostPhotoURL;
    const targetGameId = activeGameSession.gameId;

    if (activeGameSession.status === 'active' || activeGameSession.status === 'invited') {
      void endGameSessionInFirestore(activeGameSession.id, verifiedAuthUser.uid).catch(() => {});
    }

    const matched = effectivePeople.find((p) => (p.uid || p.id) === oppUid);
    const opponentPerson: Person = matched || {
      id: oppUid,
      uid: oppUid,
      name: oppName,
      initials: oppInitials,
      avatarColor: oppColor,
      photoURL: oppPhotoURL,
      regionLabel: '',
      regionGroup: 'Worldwide',
      language: 'English',
      interests: [],
      intro: '',
      isOnline: true,
      isFriend: true,
      favoriteGame: targetGameId,
    };
    handleInviteToGame(opponentPerson, targetGameId);
  };

  const handleInvitePersonToGameById = (personId: string, personName: string, gameId: GameId) => {
    const matched = effectivePeople.find((p) => (p.uid || p.id) === personId);
    if (matched) {
      handleInviteToGame(matched, gameId);
      return;
    }
    const isFriend = liveFriendUids.includes(personId);
    const isBlocked = effectiveBlockedIds.includes(personId);
    const eligibility = canInviteFriendToGame({ personName, isFriend, isBlocked });
    if (!eligibility.allowed) {
      showToast(
        eligibility.reason || 'Add this person as a friend first to play together.',
        'warning',
      );
      return;
    }
    handleStartGame(gameId);
    showToast(`Started ${getGameDisplayTitle(gameId)} with ${personName}!`);
  };

  const handleMessagePerson = (person: Person) => {
    if (verifiedAuthUser) {
      const targetUid = person.uid || person.id;
      const threadId = getDirectThreadId(verifiedAuthUser.uid, targetUid);
      const existing = effectiveConversations.find((c) => c.id === threadId);
      if (!existing) {
        const draft = buildDraftConversationForPerson(person, verifiedAuthUser.uid);
        setLiveDraftConversations((prev) =>
          prev.some((c) => c.id === draft.id) ? prev : [draft, ...prev],
        );
      }
      setActiveConversationId(threadId);
      setActiveTab('inbox');
      return;
    }

    const existing = state.conversations.find((c) => c.personId === person.id);
    if (existing) {
      setActiveConversationId(existing.id);
    } else {
      const nextId = `c-${person.id}`;
      setState((prev) => ({
        ...prev,
        conversations: [
          {
            id: nextId,
            personId: person.id,
            personName: person.name,
            personInitials: person.initials,
            avatarColor: person.avatarColor,
            regionLabel: person.regionLabel,
            language: person.language.split('·')[0].trim(),
            isRequest: false,
            unreadCount: 0,
            lastActivityMinutes: 0,
            messages: [],
          },
          ...prev.conversations,
        ],
      }));
      setActiveConversationId(nextId);
    }
    setActiveTab('inbox');
  };

  const handleBlockPerson = (personId: string, personName: string) => {
    if (callSession.activeCall?.kind === 'direct') {
      const activeConv = effectiveConversations.find(
        (c) => `dm:${c.id}` === callSession.activeCall?.channelId,
      );
      if (
        callSession.activeCall.peerUid === personId ||
        activeConv?.personId === personId
      ) {
        callSession.endCall(true);
      }
    }
    if (verifiedAuthUser && hasRemoteProfileDocRef.current) {
      void blockUserDoc(verifiedAuthUser.uid, personId, personName).catch((err) => {
        console.error(err);
      });
    }
    setState((prev) => ({
      ...prev,
      blockedPersonIds: prev.blockedPersonIds.includes(personId)
        ? prev.blockedPersonIds
        : [...prev.blockedPersonIds, personId],
    }));
    setActiveConversationId(null);
    showToast(`${personName} has been blocked.`, 'warning');
  };

  const handleUnblockPerson = (personId: string) => {
    if (verifiedAuthUser && hasRemoteProfileDocRef.current) {
      void unblockUserDoc(verifiedAuthUser.uid, personId).catch((err) => {
        console.error(err);
      });
    }
    setState((prev) => ({
      ...prev,
      blockedPersonIds: prev.blockedPersonIds.filter((id) => id !== personId),
    }));
    showToast('User unblocked.', 'info');
  };

  const handleSubmitReport = (reason: string, details: string) => {
    if (!reportTarget) return;
    if (verifiedAuthUser) {
      void submitSafetyReportToFirestore({
        reporterUid: verifiedAuthUser.uid,
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        targetName: reportTarget.name,
        reason,
        details,
      })
        .then(() => {
          showToast('Thanks for telling us. Your private safety report is saved.');
        })
        .catch((error) => {
          showToast(
            formatFirebaseErrorMessage(error, 'Unable to submit safety report.'),
            'warning',
          );
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      reports: [
        {
          id: `rep-${Date.now()}`,
          targetType: reportTarget.type,
          targetName: reportTarget.name,
          reason,
          details,
          createdAt: 'Just now',
        },
        ...prev.reports,
      ],
    }));
    showToast('Thanks for telling us. We’ll review this report.');
  };

  const handleQuizComplete = (badgeTitle: string, correctCount: number, total: number) => {
    const shouldCelebrate = shouldCelebrateQuizCompletion(
      correctCount,
      total,
      state.profile.dailyChallengeCompleted,
    );
    const isQuizWin = total > 0 && correctCount / total >= 0.6;
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    const previewBadges = state.profile.badges.includes(badgeTitle)
      ? state.profile.badges
      : [...state.profile.badges, badgeTitle];
    const nextProfile: UserProfile = {
      ...state.profile,
      dailyChallengeCompleted: true,
      gamesPlayed: state.profile.gamesPlayed + 1,
      badges: previewBadges,
      streak: streakPreview.streak,
    };
    setState((prev) => {
      const nextBadges = prev.profile.badges.includes(badgeTitle)
        ? prev.profile.badges
        : [...prev.profile.badges, badgeTitle];
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          dailyChallengeCompleted: true,
          gamesPlayed: prev.profile.gamesPlayed + 1,
          badges: nextBadges,
          streak: nextStreak,
        },
      };
    });
    syncProgressIfSignedIn(nextProfile);
    if (shouldCelebrate) {
      triggerConfetti(
        isQuizWin ? 'game-win' : 'daily-challenge',
        isQuizWin ? `World Quiz win: ${badgeTitle}` : 'Daily challenge complete',
      );
    }
    showToast(
      streakPreview.incremented
        ? `Finished ${correctCount}/${total}! Earned ${badgeTitle} · ${streakPreview.streak.current}-day streak!`
        : `Finished ${correctCount}/${total}! Earned ${badgeTitle}.`,
    );
  };

  const handleDrawShared = (word: string) => {
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    syncProgressIfSignedIn({
      ...state.profile,
      gamesPlayed: state.profile.gamesPlayed + 1,
      streak: streakPreview.streak,
    });
    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          gamesPlayed: prev.profile.gamesPlayed + 1,
          streak: nextStreak,
        },
      };
    });
    triggerConfetti('game-win', `Draw & Guess match: ${word}`);
    showToast(
      streakPreview.incremented
        ? `Shared your “${word}” sketch — ${streakPreview.streak.current}-day streak!`
        : `Shared your “${word}” sketch with your circle!`,
    );
  };

  const handleTwoTruthsGuess = (isCorrect: boolean) => {
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    syncProgressIfSignedIn({
      ...state.profile,
      gamesPlayed: state.profile.gamesPlayed + 1,
      streak: streakPreview.streak,
    });
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        gamesPlayed: prev.profile.gamesPlayed + 1,
        streak: recordDailyStreakActivity(prev.profile.streak).streak,
      },
    }));
    if (shouldCelebrateTwoTruths(isCorrect)) {
      triggerConfetti('game-win', 'Two Truths win');
    }
  };

  const handleAddTwoTruths = (item: TwoTruthsItem) => {
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    const nextProfile: UserProfile = {
      ...state.profile,
      streak: streakPreview.streak,
    };
    syncProgressIfSignedIn(nextProfile);
    if (verifiedAuthUser) {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          streak: recordDailyStreakActivity(prev.profile.streak).streak,
        },
      }));
      void publishTwoTruthsToFirestore(verifiedAuthUser.uid, state.profile, item)
        .then(() => {
          showToast(
            streakPreview.incremented
              ? `Posted to the global circle! ${streakPreview.streak.current}-day streak.`
              : 'Posted your Two Truths and a Lie to the circle!',
          );
        })
        .catch((error) => {
          showToast(
            formatFirebaseErrorMessage(error, 'Unable to post Two Truths card.'),
            'warning',
          );
        });
      return;
    }

    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streak: nextStreak,
        },
        customTwoTruths: [item, ...prev.customTwoTruths],
      };
    });
    showToast(
      streakPreview.incremented
        ? `Posted your Two Truths and a Lie! ${streakPreview.streak.current}-day streak.`
        : 'Posted your Two Truths and a Lie!',
    );
  };

  const handleJoinRoom = (roomId: string) => {
    setState((prev) => ({
      ...prev,
      joinedRoomIds: prev.joinedRoomIds.includes(roomId)
        ? prev.joinedRoomIds
        : [...prev.joinedRoomIds, roomId],
    }));
    setActiveTab('rooms');
    setActiveRoomId(roomId);
    showToast('Joined room. Tap Voice call anytime to talk.', 'info');
  };

  const handleCreateRoom = async (input: CreateRoomInput, startVoiceCall: boolean) => {
    const clean = sanitizeCreateRoomInput(input);
    if (!clean) {
      throw new Error('Room name needs at least 3 characters.');
    }

    let createdRoom: Room;
    if (verifiedAuthUser) {
      const saved = await createRoomInFirestore(verifiedAuthUser.uid, state.profile, clean);
      setLiveRooms((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      createdRoom = {
        id: saved.id,
        title: saved.title,
        topic: saved.topic,
        description: saved.description,
        category: saved.category,
        language: saved.language,
        hostUid: saved.hostUid,
        hostName: saved.hostName,
        hostInitials: saved.hostInitials,
        hostColor: saved.hostColor,
        participantsCount: 1,
        rules: saved.rules,
        messages: [],
      };
    } else {
      const roomId = `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      createdRoom = {
        id: roomId,
        title: clean.title,
        topic: clean.topic,
        description: clean.description,
        category: clean.category,
        language: clean.language,
        hostUid: state.profile.uid,
        hostName: state.profile.displayName,
        hostInitials: state.profile.avatarInitials,
        hostColor: state.profile.avatarColor,
        participantsCount: 1,
        rules: clean.rules,
        messages: [],
      };
      setState((prev) => ({
        ...prev,
        rooms: [createdRoom, ...prev.rooms],
      }));
    }

    setActiveTab('rooms');
    setActiveRoomId(createdRoom.id);
    if (startVoiceCall) {
      handleRequestGroupCall(createdRoom, 'voice', { startMuted: false });
      showToast(`Created "${createdRoom.title}" and started voice call!`);
    } else {
      showToast(`Created "${createdRoom.title}"!`);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      if (verifiedAuthUser) {
        await deleteRoomInFirestore(roomId);
        setLiveRooms((prev) => prev.filter((r) => r.id !== roomId));
      } else {
        setState((prev) => ({
          ...prev,
          rooms: prev.rooms.filter((r) => r.id !== roomId),
        }));
      }
      setActiveRoomId((prev) => (prev === roomId ? null : prev));
      showToast('Room deleted.', 'info');
    } catch (error) {
      showToast(formatFirebaseErrorMessage(error, 'Could not delete room.'), 'warning');
    }
  };

  const handleSendRoomMessage = (roomId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    if (verifiedAuthUser) {
      const nextStreak = streakPreview.streak;
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          streak: nextStreak,
        },
      }));
      syncProgressIfSignedIn({ ...stateRef.current.profile, streak: nextStreak });
      void sendRoomMessageToFirestore(roomId, verifiedAuthUser.uid, state.profile, trimmed)
        .then(() => {
          if (streakPreview.incremented) {
            showToast(`${streakPreview.streak.current}-day streak! Great to chat with the room today.`);
          }
        })
        .catch((error) => {
          showToast(
            formatFirebaseErrorMessage(error, 'Unable to send room message.'),
            'warning',
          );
        });
      return;
    }

    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streak: nextStreak,
        },
        rooms: prev.rooms.map((room) =>
          room.id === roomId
            ? {
                ...room,
                messages: [
                  ...room.messages,
                  {
                    id: `rm-${Date.now()}`,
                    senderName: prev.profile.displayName,
                    senderInitials: prev.profile.avatarInitials,
                    avatarColor: prev.profile.avatarColor,
                    text: trimmed,
                    timestamp: 'Just now',
                    isSelf: true,
                  },
                ],
              }
            : room,
        ),
      };
    });
    if (streakPreview.incremented) {
      showToast(`${streakPreview.streak.current}-day streak! Great to chat with the room today.`);
    }
  };

  const handleSelectConversation = (id: string | null) => {
    setActiveConversationId(id);
    if (!id) return;
    closeMessageNotifications(id);
    if (verifiedAuthUser) {
      const matched = liveThreads.find((t) => t.id === id);
      if (matched) {
        const unread =
          verifiedAuthUser.uid === matched.uidA ? matched.unreadForA : matched.unreadForB;
        if (unread > 0) {
          void markDirectThreadReadInFirestore(
            matched.id,
            verifiedAuthUser.uid,
            matched.uidA,
          ).catch(() => {});
        }
      }
      return;
    }

    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === id ? { ...c, unreadCount: 0 } : c,
      ),
    }));
  };

  const handleSendChatMessage = (
    conversationId: string,
    text: string,
    isVoiceNote = false,
    voiceDuration?: string,
    media?: { type: 'image' | 'video'; url: string },
  ) => {
    const streakPreview = recordDailyStreakActivity(state.profile.streak);
    if (verifiedAuthUser) {
      const conv = effectiveConversations.find((c) => c.id === conversationId);
      if (!conv) return;
      const matchedPerson = effectivePeople.find((p) => (p.uid || p.id) === conv.personId);
      const areFriends =
        Boolean(matchedPerson?.isFriend) || liveFriendUids.includes(conv.personId);
      const nextStreak = streakPreview.streak;

      void sendDirectMessageToFirestore({
        selfUid: verifiedAuthUser.uid,
        selfProfile: state.profile,
        peer: {
          uid: conv.personId,
          name: matchedPerson?.name || conv.personName,
          initials: matchedPerson?.initials || conv.personInitials,
          avatarColor: matchedPerson?.avatarColor || conv.avatarColor,
          photoURL: matchedPerson?.photoURL || conv.personPhotoURL,
          regionLabel: matchedPerson?.regionLabel || conv.regionLabel,
          language: matchedPerson?.language || conv.language,
        },
        text,
        isVoiceNote,
        voiceDuration,
        mediaType: media?.type,
        mediaUrl: media?.url,
        areFriends,
      })
        .then((threadId) => {
          setLiveDraftConversations((prev) => prev.filter((d) => d.id !== threadId));
          setState((prev) => ({
            ...prev,
            profile: { ...prev.profile, streak: nextStreak },
          }));
          syncProgressIfSignedIn({ ...stateRef.current.profile, streak: nextStreak });
          if (streakPreview.incremented) {
            showToast(`Sent! ${nextStreak.current}-day streak active today.`);
          }
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not send message.');
          showToast(msg, 'warning');
        });
      return;
    }

    setState((prev) => {
      const nextStreak = recordDailyStreakActivity(prev.profile.streak).streak;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streak: nextStreak,
        },
        conversations: prev.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                lastActivityMinutes: 0,
                messages: [
                  ...c.messages,
                  {
                    id: `m-${Date.now()}`,
                    sender: 'self',
                    text,
                    isVoiceNote,
                    voiceDuration: isVoiceNote ? voiceDuration || '0:01' : undefined,
                    mediaType: media?.type,
                    mediaUrl: media?.url,
                    timestamp: 'Now',
                  },
                ],
              }
            : c,
        ),
      };
    });
    if (streakPreview.incremented) {
      showToast(`Sent! ${streakPreview.streak.current}-day streak active today.`);
    }
  };

  const handleReactMessage = (conversationId: string, messageId: string, emoji: string) => {
    if (emoji) playReactionFeedback(emoji);
    else triggerHaptic('light');
    if (verifiedAuthUser) {
      void reactToDirectMessageInFirestore(conversationId, messageId, emoji).catch((error) => {
        const msg = formatFirebaseErrorMessage(error, 'Could not react to message.');
        showToast(msg, 'warning');
      });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, reaction: emoji || undefined } : m,
              ),
            }
          : c,
      ),
    }));
  };

  const handleEditMessage = (conversationId: string, messageId: string, nextText: string) => {
    const clean = nextText.trim();
    if (!clean) return;
    if (verifiedAuthUser) {
      void editDirectMessageInFirestore(
        conversationId,
        messageId,
        clean,
        verifiedAuthUser.uid,
      )
        .then(() => {
          showToast('Message updated.');
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not edit message.');
          showToast(msg, 'warning');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, text: clean, isEdited: true } : m,
              ),
            }
          : c,
      ),
    }));
    showToast('Message updated.');
  };

  const handleDeleteMessageForEveryone = (
    conversationId: string,
    messageId: string,
    mediaUrl?: string,
  ) => {
    if (verifiedAuthUser) {
      void deleteMessageForEveryoneInFirestore(conversationId, messageId, mediaUrl)
        .then(() => {
          showToast('Message deleted for everyone.');
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not delete message for everyone.');
          showToast(msg, 'warning');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId
                  ? {
                      ...m,
                      isDeletedForEveryone: true,
                      text: '[deleted]',
                      reaction: undefined,
                      isVoiceNote: false,
                      voiceDuration: undefined,
                      mediaType: undefined,
                      mediaUrl: undefined,
                    }
                  : m,
              ),
            }
          : c,
      ),
    }));
    showToast('Message deleted for everyone.');
  };

  const handleDeleteMessageForMe = (conversationId: string, messageId: string) => {
    if (verifiedAuthUser) {
      void deleteMessageForMeInFirestore(conversationId, messageId, verifiedAuthUser.uid)
        .then(() => {
          showToast('Message removed for you.');
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not remove message.');
          showToast(msg, 'warning');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) }
          : c,
      ),
    }));
    showToast('Message removed for you.');
  };

  const handleAcceptRequest = (conversationId: string) => {
    if (verifiedAuthUser) {
      void acceptDirectThreadRequestInFirestore(conversationId)
        .then(() => {
          showToast('Request accepted. Say hello whenever you’re ready.');
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not accept message request.');
          showToast(msg, 'warning');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, isRequest: false, unreadCount: 0 } : c,
      ),
    }));
    showToast('Request accepted. Say hello whenever you’re ready.');
  };

  const handleIgnoreRequest = (conversationId: string) => {
    if (verifiedAuthUser) {
      void ignoreDirectThreadRequestInFirestore(conversationId)
        .then(() => {
          setActiveConversationId(null);
          showToast('Message request ignored.', 'info');
        })
        .catch((error) => {
          const msg = formatFirebaseErrorMessage(error, 'Could not ignore message request.');
          showToast(msg, 'warning');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.filter((c) => c.id !== conversationId),
    }));
    setActiveConversationId(null);
    showToast('Message request ignored.', 'info');
  };

  const handleLoadMorePosts = async () => {
    if (!verifiedAuthUser || !hasMoreLivePosts || loadingMoreLivePosts) return;
    setLoadingMoreLivePosts(true);
    try {
      const res = await fetchSocialPostsPage({
        selfUid: verifiedAuthUser.uid,
        friendUids: liveFriendUids,
        blockedIds: effectiveBlockedIds,
        publicCursor: livePostsCursor,
      });
      setLivePosts((prev) =>
        filterAndSortPosts([...prev, ...res.posts], {
          selfUid: verifiedAuthUser.uid,
          friendUids: liveFriendUids,
          blockedIds: effectiveBlockedIds,
        }),
      );
      setLivePostsCursor(res.publicCursor);
      setHasMoreLivePosts(res.hasMorePublic);
      const moreLiked = await fetchUserLikedPostIds(
        verifiedAuthUser.uid,
        res.posts.map((p) => p.id),
      );
      if (moreLiked.length > 0) {
        setLiveLikedPostIds((prev) => Array.from(new Set([...prev, ...moreLiked])));
      }
    } catch (error) {
      showToast(formatFirebaseErrorMessage(error, 'Unable to load more posts right now.'), 'warning');
    } finally {
      setLoadingMoreLivePosts(false);
    }
  };

  const handleCreatePost = async (params: {
    imageResult?: ProcessedImageResult;
    extraImages?: ProcessedImageResult[];
    videoFile?: File;
    videoPreviewUrl?: string;
    thumbnailImage?: ProcessedImageResult | null;
    caption: string;
    visibility: PostVisibility;
    textOnly?: boolean;
    backgroundId?: string;
  }) => {
    const isTextOnly = Boolean(params.textOnly);
    const isVideo = !isTextOnly && Boolean(params.videoFile);
    if (isTextOnly) {
      if (!params.caption.trim()) {
        throw new Error('Please write something to share.');
      }
    } else if (!params.videoFile && !params.imageResult) {
      throw new Error('Please choose a photo or video to share.');
    }

    const extraImages =
      !isTextOnly && !isVideo && Array.isArray(params.extraImages)
        ? params.extraImages.slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS - 1)
        : [];
    const isMultiPhoto = extraImages.length > 0;

    if (verifiedAuthUser) {
      const docId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      let uploaded: { downloadUrl: string; storagePath: string };
      let mediaUrls: string[] | undefined;
      let mediaPaths: string[] | undefined;
      let uploadedThumbUrl: string | null = null;
      if (isTextOnly) {
        const media = buildTextPostMedia(params.backgroundId);
        uploaded = { downloadUrl: media.imageUrl, storagePath: media.storagePath };
      } else if (params.videoFile) {
        const videoPromise = uploadChatVideoToStorage({ file: params.videoFile, docId });
        const thumbPromise = params.thumbnailImage
          ? uploadCompressedImageToStorage({
              blob: params.thumbnailImage.blob,
              folder: 'posts',
              uid: verifiedAuthUser.uid,
              docId: `${docId}_thumb`,
            }).catch(() => null)
          : Promise.resolve(null);
        const [videoRes, thumbRes] = await Promise.all([videoPromise, thumbPromise]);
        uploaded = videoRes;
        uploadedThumbUrl = thumbRes?.downloadUrl ?? null;
      } else if (isMultiPhoto) {
        const allResults = [params.imageResult!, ...extraImages];
        const uploadedAll = await Promise.all(
          allResults.map((img, idx) =>
            uploadCompressedImageToStorage({
              blob: img.blob,
              folder: 'posts',
              uid: verifiedAuthUser.uid,
              docId: idx === 0 ? docId : `${docId}_${idx + 1}`,
            }),
          ),
        );
        uploaded = uploadedAll[0];
        mediaUrls = uploadedAll.map((item) => item.downloadUrl);
        mediaPaths = uploadedAll.map((item) => item.storagePath);
      } else {
        uploaded = await uploadCompressedImageToStorage({
          blob: params.imageResult!.blob,
          folder: 'posts',
          uid: verifiedAuthUser.uid,
          docId,
        });
      }
      const finalCaption = uploadedThumbUrl
        ? appendThumbnailTagToCaption(params.caption, uploadedThumbUrl)
        : params.caption;
      const created = await createSocialPostInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: uploaded.downloadUrl,
        storagePath: uploaded.storagePath,
        mediaUrls,
        mediaPaths,
        caption: finalCaption,
        visibility: params.visibility,
      });
      const createdWithThumb: SocialPost = uploadedThumbUrl
        ? { ...created, thumbnailUrl: uploadedThumbUrl }
        : created;
      setLivePosts((prev) => [createdWithThumb, ...prev]);
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      }));
      showToast(
        isTextOnly
          ? 'Your status post is live!'
          : isVideo
            ? 'Your video post is live!'
            : 'Your photo post is live!',
      );

      // Best-effort notifications: @mentions + friends' new-post feed alert
      const previewUrl = isTextOnly
        ? undefined
        : uploadedThumbUrl || (!isVideo ? uploaded.downloadUrl : undefined);
      const mentioned = resolveMentionedPeople(finalCaption, effectivePeople, verifiedAuthUser.uid);
      const mentionedUids = new Set(mentioned.map((m) => m.uid ?? m.id));
      const postAlerts: CreateNotificationInput[] = [];
      for (const m of mentioned) {
        const rUid = m.uid ?? m.id;
        if (!rUid) continue;
        postAlerts.push({
          recipientUid: rUid,
          actorUid: verifiedAuthUser.uid,
          actorName: state.profile.displayName,
          actorUsername: state.profile.username,
          actorInitials: state.profile.avatarInitials,
          actorColor: state.profile.avatarColor,
          actorPhotoURL: state.profile.photoURL,
          type: 'post_mention',
          targetId: created.id,
          targetPreviewUrl: previewUrl,
          snippet: finalCaption,
        });
      }
      for (const friendUid of liveFriendUids.slice(0, NOTIFICATION_LIMITS.MAX_FRIEND_POST_FANOUT)) {
        if (!friendUid || friendUid === verifiedAuthUser.uid || mentionedUids.has(friendUid)) continue;
        postAlerts.push({
          recipientUid: friendUid,
          actorUid: verifiedAuthUser.uid,
          actorName: state.profile.displayName,
          actorUsername: state.profile.username,
          actorInitials: state.profile.avatarInitials,
          actorColor: state.profile.avatarColor,
          actorPhotoURL: state.profile.photoURL,
          type: 'friend_post',
          targetId: created.id,
          targetPreviewUrl: previewUrl,
          snippet: finalCaption,
        });
      }
      if (postAlerts.length > 0) {
        void fanoutNotificationsBatch(postAlerts);
      }
      // Also notify mentioned people directly in Chat so they can open & repost immediately
      if (mentioned.length > 0) {
        const mentionShareUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}?${isVideo ? 'reel' : 'post'}=${encodeURIComponent(created.id)}`
            : undefined;
        const mentionMsgText = buildMentionPostChatMessage(
          state.profile.displayName,
          finalCaption,
          mentionShareUrl,
          isVideo,
        );
        const dmMediaType: 'image' | 'video' | undefined = isTextOnly
          ? undefined
          : uploadedThumbUrl && /^https?:\/\//i.test(uploadedThumbUrl) && uploadedThumbUrl.length <= 512
            ? 'image'
            : isVideo && /^https?:\/\//i.test(uploaded.downloadUrl) && uploaded.downloadUrl.length <= 512
              ? 'video'
              : !isVideo && /^https?:\/\//i.test(uploaded.downloadUrl) && uploaded.downloadUrl.length <= 512
                ? 'image'
                : undefined;
        const dmMediaUrl =
          dmMediaType === 'image' ? uploadedThumbUrl || uploaded.downloadUrl : dmMediaType === 'video' ? uploaded.downloadUrl : undefined;
        for (const m of mentioned) {
          const rUid = m.uid ?? m.id;
          if (!rUid || rUid === verifiedAuthUser.uid) continue;
          const fullPeer = effectivePeople.find((p) => (p.uid ?? p.id) === rUid);
          void sendDirectMessageToFirestore({
            selfUid: verifiedAuthUser.uid,
            selfProfile: state.profile,
            peer: {
              uid: rUid,
              name: fullPeer?.name || m.name,
              initials: fullPeer?.initials,
              avatarColor: fullPeer?.avatarColor,
              photoURL: fullPeer?.photoURL,
              regionLabel: fullPeer?.regionLabel,
              language: fullPeer?.language,
            },
            text: mentionMsgText,
            isVoiceNote: false,
            mediaType: dmMediaType,
            mediaUrl: dmMediaUrl,
            areFriends: liveFriendUids.includes(rUid),
          }).catch(() => {});
        }
      }
      return;
    }

    const textMedia = isTextOnly ? buildTextPostMedia(params.backgroundId) : null;
    const newPost: SocialPost = {
      id: `post-${Date.now()}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorUsername: state.profile.username,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      regionLabel: state.profile.country,
      imageUrl: textMedia
        ? textMedia.imageUrl
        : params.videoFile
          ? params.videoPreviewUrl || URL.createObjectURL(params.videoFile)
          : params.imageResult!.previewDataUrl,
      mediaUrls: isMultiPhoto
        ? [params.imageResult!.previewDataUrl, ...extraImages.map((img) => img.previewDataUrl)]
        : undefined,
      thumbnailUrl: !isTextOnly && params.videoFile ? params.thumbnailImage?.previewDataUrl : undefined,
      storagePath: textMedia
        ? textMedia.storagePath
        : params.videoFile
          ? 'local/chat_videos/guest'
          : undefined,
      caption: params.caption,
      visibility: params.visibility,
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      socialPosts: [newPost, ...(prev.socialPosts ?? [])],
    }));
    showToast(
      isTextOnly
        ? 'Your status post is live!'
        : isVideo
          ? 'Your video post is live!'
          : 'Your photo post is live!',
    );
  };

  const handleUpdatePost = async (
    postId: string,
    caption: string,
    visibility: PostVisibility,
  ) => {
    if (verifiedAuthUser) {
      await updateSocialPostInFirestore({ postId, caption, visibility });
      setLivePosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, caption, visibility } : p)),
      );
      showToast('Post updated.');
      return;
    }
    setState((prev) => ({
      ...prev,
      socialPosts: (prev.socialPosts ?? []).map((p) =>
        p.id === postId ? { ...p, caption, visibility } : p,
      ),
    }));
    showToast('Post updated.');
  };

  const handleDeletePost = async (post: SocialPost) => {
    if (verifiedAuthUser) {
      await deleteSocialPostInFirestore({
        post,
        authorUid: verifiedAuthUser.uid,
        currentPostsCount: state.profile.postsCount ?? 0,
      });
      setLivePosts((prev) => prev.filter((p) => p.id !== post.id));
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, postsCount: Math.max(0, (prev.profile.postsCount ?? 0) - 1) },
      }));
      showToast('Post deleted.', 'info');
      return;
    }
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, postsCount: Math.max(0, (prev.profile.postsCount ?? 0) - 1) },
      socialPosts: (prev.socialPosts ?? []).filter((p) => p.id !== post.id),
    }));
    showToast('Post deleted.', 'info');
  };

  const handleToggleLikePost = async (post: SocialPost) => {
    if (verifiedAuthUser) {
      const wasLiked = liveLikedPostIds.includes(post.id);
      if (wasLiked) triggerHaptic('light');
      else playReactionFeedback('❤️');
      const res = await togglePostLikeInFirestore({
        postId: post.id,
        likerUid: verifiedAuthUser.uid,
      });
      setLivePosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: res.likesCount } : p)),
      );
      setLiveLikedPostIds((prev) =>
        res.liked
          ? Array.from(new Set([...prev, post.id]))
          : prev.filter((id) => id !== post.id),
      );
      if (res.liked && post.authorUid && post.authorUid !== verifiedAuthUser.uid) {
        const previewUrl =
          post.thumbnailUrl ||
          (!post.storagePath?.includes('chat_videos') && !post.imageUrl.includes('/video/upload/')
            ? post.imageUrl
            : undefined);
        void createUserNotification({
          recipientUid: post.authorUid,
          actorUid: verifiedAuthUser.uid,
          actorName: state.profile.displayName,
          actorUsername: state.profile.username,
          actorInitials: state.profile.avatarInitials,
          actorColor: state.profile.avatarColor,
          actorPhotoURL: state.profile.photoURL,
          type: 'post_like',
          targetId: post.id,
          targetPreviewUrl: previewUrl,
          snippet: post.caption,
        });
      }
      return;
    }

    const wasLiked = (state.likedPostIds ?? []).includes(post.id);
    if (wasLiked) triggerHaptic('light');
    else playReactionFeedback('❤️');

    setState((prev) => {
      const liked = prev.likedPostIds ?? [];
      const already = liked.includes(post.id);
      return {
        ...prev,
        likedPostIds: already ? liked.filter((id) => id !== post.id) : [...liked, post.id],
        socialPosts: (prev.socialPosts ?? []).map((p) =>
          p.id === post.id
            ? { ...p, likesCount: Math.max(0, p.likesCount + (already ? -1 : 1)) }
            : p,
        ),
      };
    });
  };

  const handleAddPostComment = async (postId: string, text: string) => {
    if (verifiedAuthUser) {
      const nextCount = await addPostCommentInFirestore({
        postId,
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        text,
      });
      setLivePosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount: nextCount } : p)),
      );
      const targetPost = livePosts.find((p) => p.id === postId);
      const previewUrl =
        targetPost?.thumbnailUrl ||
        (targetPost &&
        !targetPost.storagePath?.includes('chat_videos') &&
        !targetPost.imageUrl.includes('/video/upload/')
          ? targetPost.imageUrl
          : undefined);
      const commentAlerts: CreateNotificationInput[] = [];
      const notifiedUids = new Set<string>();
      if (targetPost && targetPost.authorUid && targetPost.authorUid !== verifiedAuthUser.uid) {
        notifiedUids.add(targetPost.authorUid);
        commentAlerts.push({
          recipientUid: targetPost.authorUid,
          actorUid: verifiedAuthUser.uid,
          actorName: state.profile.displayName,
          actorUsername: state.profile.username,
          actorInitials: state.profile.avatarInitials,
          actorColor: state.profile.avatarColor,
          actorPhotoURL: state.profile.photoURL,
          type: 'post_comment',
          targetId: postId,
          targetPreviewUrl: previewUrl,
          snippet: text,
        });
      }
      const mentioned = resolveMentionedPeople(text, effectivePeople, verifiedAuthUser.uid);
      for (const m of mentioned) {
        const rUid = m.uid ?? m.id;
        if (!rUid || notifiedUids.has(rUid)) continue;
        notifiedUids.add(rUid);
        commentAlerts.push({
          recipientUid: rUid,
          actorUid: verifiedAuthUser.uid,
          actorName: state.profile.displayName,
          actorUsername: state.profile.username,
          actorInitials: state.profile.avatarInitials,
          actorColor: state.profile.avatarColor,
          actorPhotoURL: state.profile.photoURL,
          type: 'post_mention',
          targetId: postId,
          targetPreviewUrl: previewUrl,
          snippet: text,
        });
      }
      if (commentAlerts.length > 0) {
        void fanoutNotificationsBatch(commentAlerts);
      }
      return;
    }

    const newComment: PostComment = {
      id: `cmt-${Date.now()}`,
      postId,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorUsername: state.profile.username,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      text,
      createdAtMs: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      commentsByPostId: {
        ...(prev.commentsByPostId ?? {}),
        [postId]: [...(prev.commentsByPostId?.[postId] ?? []), newComment],
      },
      socialPosts: (prev.socialPosts ?? []).map((p) =>
        p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p,
      ),
    }));
  };

  const handleDeletePostComment = async (postId: string, commentId: string) => {
    if (verifiedAuthUser) {
      const nextCount = await deletePostCommentInFirestore({ postId, commentId });
      setLivePosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount: nextCount } : p)),
      );
      showToast('Comment removed.', 'info');
      return;
    }
    setState((prev) => ({
      ...prev,
      commentsByPostId: {
        ...(prev.commentsByPostId ?? {}),
        [postId]: (prev.commentsByPostId?.[postId] ?? []).filter((c) => c.id !== commentId),
      },
      socialPosts: (prev.socialPosts ?? []).map((p) =>
        p.id === postId ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) } : p,
      ),
    }));
    showToast('Comment removed.', 'info');
  };

  const handleReplyToStatus = async (status: ImageStatus, messageText: string) => {
    const cleanText = messageText.trim();
    if (!cleanText) return;
    if (verifiedAuthUser) {
      await sendDirectMessageToFirestore({
        selfUid: verifiedAuthUser.uid,
        selfProfile: state.profile,
        peer: {
          uid: status.authorUid,
          name: status.authorName,
          initials: status.authorInitials,
          avatarColor: status.avatarColor,
          photoURL: status.authorPhotoURL,
          regionLabel: 'MastiLoop',
          language: 'Global',
        },
        text: cleanText,
        isVoiceNote: false,
        areFriends: true,
      });
      return;
    }

    setState((prev) => {
      const existing = prev.conversations.find((c) => c.personId === status.authorUid);
      const nextMsg = {
        id: `m-${Date.now()}`,
        sender: 'self' as const,
        text: cleanText,
        timestamp: 'Now',
      };
      if (existing) {
        return {
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === existing.id
              ? { ...c, lastActivityMinutes: 0, messages: [...c.messages, nextMsg] }
              : c,
          ),
        };
      }
      return {
        ...prev,
        conversations: [
          {
            id: `c-${Date.now()}`,
            personId: status.authorUid,
            personName: status.authorName,
            personInitials: status.authorInitials,
            avatarColor: status.avatarColor,
            photoURL: status.authorPhotoURL,
            regionLabel: 'MastiLoop',
            language: 'Global',
            status: 'online' as const,
            lastActivityMinutes: 0,
            unreadCount: 0,
            isRequest: false,
            messages: [nextMsg],
          },
          ...prev.conversations,
        ],
      };
    });
  };

  const handleSharePostToPerson = async (
    post: SocialPost,
    person: Person,
    options?: { note?: string; silent?: boolean },
  ) => {
    const isReel = isVideoPostMedia(post.imageUrl, post.storagePath);
    const thumbnailUrl =
      post.thumbnailUrl || extractThumbnailFromCaption(post.caption).thumbnailUrl || undefined;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?${isReel ? 'reel' : 'post'}=${encodeURIComponent(post.id)}`
        : undefined;
    const baseShareText = isReel
      ? buildReelShareChatMessage(post, shareUrl)
      : buildPostShareChatMessage(post, shareUrl);
    const trimmedNote = options?.note?.trim() ?? '';
    const shareText = trimmedNote ? `${trimmedNote}\n\n${baseShareText}` : baseShareText;
    const remoteThumb =
      thumbnailUrl && /^https?:\/\//i.test(thumbnailUrl) && thumbnailUrl.length <= 512
        ? thumbnailUrl
        : undefined;
    const remoteMediaType: 'image' | 'video' | undefined = remoteThumb
      ? 'image'
      : isReel && /^https?:\/\//i.test(post.imageUrl) && post.imageUrl.length <= 512
        ? 'video'
        : !isReel && /^https?:\/\//i.test(post.imageUrl) && post.imageUrl.length <= 512
          ? 'image'
          : undefined;
    const remoteMediaUrl =
      remoteMediaType === 'image' ? remoteThumb || post.imageUrl : remoteMediaType === 'video' ? post.imageUrl : undefined;

    if (verifiedAuthUser) {
      const targetUid = person.uid || person.id;
      await sendDirectMessageToFirestore({
        selfUid: verifiedAuthUser.uid,
        selfProfile: state.profile,
        peer: {
          uid: targetUid,
          name: person.name,
          initials: person.initials,
          avatarColor: person.avatarColor,
          photoURL: person.photoURL,
          regionLabel: person.regionLabel,
          language: person.language,
        },
        text: shareText,
        isVoiceNote: false,
        mediaType: remoteMediaType,
        mediaUrl: remoteMediaUrl,
        areFriends: true,
      });
      if (!options?.silent) {
        showToast(
          isReel
            ? `Shared Reel link & thumbnail with ${person.name}!`
            : `Shared post with ${person.name} in Inbox.`,
        );
      }
      return;
    }

    setState((prev) => {
      const existing = prev.conversations.find((c) => c.personId === person.id);
      const localMediaType: 'image' | 'video' | undefined = thumbnailUrl
        ? 'image'
        : isReel
          ? 'video'
          : 'image';
      const localMediaUrl = thumbnailUrl || post.imageUrl;
      const nextMsg = {
        id: `m-${Date.now()}`,
        sender: 'self' as const,
        text: shareText,
        timestamp: 'Now',
        mediaType: localMediaType,
        mediaUrl: localMediaUrl,
      };
      if (existing) {
        return {
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === existing.id
              ? { ...c, lastActivityMinutes: 0, messages: [...c.messages, nextMsg] }
              : c,
          ),
        };
      }
      return {
        ...prev,
        conversations: [
          {
            id: `c-${person.id}`,
            personId: person.id,
            personName: person.name,
            personInitials: person.initials,
            avatarColor: person.avatarColor,
            regionLabel: person.regionLabel,
            language: person.language.split('·')[0].trim(),
            isRequest: false,
            unreadCount: 0,
            lastActivityMinutes: 0,
            messages: [nextMsg],
          },
          ...prev.conversations,
        ],
      };
    });
    if (!options?.silent) {
      showToast(
        isReel
          ? `Shared Reel with ${person.name} in Inbox.`
          : `Shared post with ${person.name} in Inbox.`,
      );
    }
  };

  const handlePublishStatus = async (params: {
    imageResult?: ProcessedImageResult;
    videoFile?: File;
    videoPreviewUrl?: string;
    caption: string;
    visibility: PostVisibility;
  }) => {
    if (verifiedAuthUser) {
      let mediaUrl = '';
      let storagePath = '';
      if (params.videoFile) {
        const docId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const uploadedVideo = await uploadChatVideoToStorage({
          file: params.videoFile,
          docId,
        });
        mediaUrl = uploadedVideo.downloadUrl;
        storagePath = uploadedVideo.storagePath;
      } else if (params.imageResult) {
        const docId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const uploaded = await uploadCompressedImageToStorage({
          blob: params.imageResult.blob,
          folder: 'statuses',
          uid: verifiedAuthUser.uid,
          docId,
        });
        mediaUrl = uploaded.downloadUrl;
        storagePath = uploaded.storagePath;
      } else {
        throw new Error('Please choose a photo or video for your story.');
      }

      const created = await createImageStatusInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: mediaUrl,
        storagePath,
        caption: params.caption,
        visibility: params.visibility,
      });
      setLiveStatuses((prev) => [...prev, created]);
      showToast('Story shared!');

      const mentioned = resolveMentionedPeople(params.caption, effectivePeople, verifiedAuthUser.uid);
      if (mentioned.length > 0) {
        const storyPreview = !params.videoFile ? mediaUrl : undefined;
        void fanoutNotificationsBatch(
          mentioned.map((m) => ({
            recipientUid: m.uid ?? m.id,
            actorUid: verifiedAuthUser.uid,
            actorName: state.profile.displayName,
            actorUsername: state.profile.username,
            actorInitials: state.profile.avatarInitials,
            actorColor: state.profile.avatarColor,
            actorPhotoURL: state.profile.photoURL,
            type: 'story_mention',
            targetId: verifiedAuthUser.uid,
            targetPreviewUrl: storyPreview,
            snippet: params.caption,
          })),
        );
        // Also deliver the story mention directly in Chat
        const storyShareUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}?story=${encodeURIComponent(verifiedAuthUser.uid)}`
            : undefined;
        const storyDmText = buildMentionStoryChatMessage(
          state.profile.displayName,
          params.caption,
          storyShareUrl,
        );
        const dmMediaType: 'image' | 'video' | undefined =
          /^https?:\/\//i.test(mediaUrl) && mediaUrl.length <= 512
            ? params.videoFile
              ? 'video'
              : 'image'
            : undefined;
        for (const m of mentioned) {
          const rUid = m.uid ?? m.id;
          if (!rUid || rUid === verifiedAuthUser.uid) continue;
          const fullPeer = effectivePeople.find((p) => (p.uid ?? p.id) === rUid);
          void sendDirectMessageToFirestore({
            selfUid: verifiedAuthUser.uid,
            selfProfile: state.profile,
            peer: {
              uid: rUid,
              name: fullPeer?.name || m.name,
              initials: fullPeer?.initials,
              avatarColor: fullPeer?.avatarColor,
              photoURL: fullPeer?.photoURL,
              regionLabel: fullPeer?.regionLabel,
              language: fullPeer?.language,
            },
            text: storyDmText,
            isVoiceNote: false,
            mediaType: dmMediaType,
            mediaUrl: dmMediaType ? mediaUrl : undefined,
            areFriends: liveFriendUids.includes(rUid),
          }).catch(() => {});
        }
      }
      return;
    }

    const localUrl =
      params.videoPreviewUrl ||
      (params.videoFile ? URL.createObjectURL(params.videoFile) : '') ||
      params.imageResult?.previewDataUrl ||
      '';
    if (!localUrl) {
      throw new Error('Please choose a photo or video for your story.');
    }

    const now = Date.now();
    const newStatus: ImageStatus = {
      id: `st-${now}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      imageUrl: localUrl,
      storagePath: params.videoFile ? `chat_videos/local_${now}.mp4` : undefined,
      caption: params.caption,
      visibility: params.visibility,
      viewsCount: 0,
      createdAtMs: now,
      expiresAtMs: now + STATUS_LIFETIME_MS,
    };
    setState((prev) => ({
      ...prev,
      socialStatuses: [...(prev.socialStatuses ?? []), newStatus],
    }));
    showToast('Status shared! It will disappear after 24 hours.');
  };

  const handleRecordStatusView = (status: ImageStatus) => {
    if (verifiedAuthUser) {
      if (status.authorUid === verifiedAuthUser.uid) return;
      if (liveViewedStatusIds.includes(status.id)) return;
      setLiveViewedStatusIds((prev) => [...prev, status.id]);
      void recordStatusViewInFirestore({
        statusId: status.id,
        viewerUid: verifiedAuthUser.uid,
        profile: state.profile,
      }).then((nextCount) => {
        if (typeof nextCount === 'number') {
          setLiveStatuses((prev) =>
            prev.map((s) => (s.id === status.id ? { ...s, viewsCount: nextCount } : s)),
          );
        }
      });
      return;
    }

    if (status.authorUid === 'local-self') return;
    setState((prev) => {
      const viewed = prev.viewedStatusIds ?? [];
      if (viewed.includes(status.id)) return prev;
      return {
        ...prev,
        viewedStatusIds: [...viewed, status.id],
        socialStatuses: (prev.socialStatuses ?? []).map((s) =>
          s.id === status.id ? { ...s, viewsCount: s.viewsCount + 1 } : s,
        ),
      };
    });
  };

  const handleDeleteStatus = async (status: ImageStatus) => {
    if (verifiedAuthUser) {
      await deleteImageStatusInFirestore(status);
      setLiveStatuses((prev) => prev.filter((s) => s.id !== status.id));
      showToast('Status removed.', 'info');
      return;
    }
    setState((prev) => ({
      ...prev,
      socialStatuses: (prev.socialStatuses ?? []).filter((s) => s.id !== status.id),
    }));
    showToast('Status removed.', 'info');
  };

  const handleRepostPost = async (
    post: SocialPost,
    options?: { note?: string; visibility?: PostVisibility },
  ) => {
    const isTextOnly = isTextOnlyPost(post);
    const isVideo = !isTextOnly && isVideoPostMedia(post.imageUrl, post.storagePath);
    const textMedia = isTextOnly ? buildTextPostMedia(getTextPostBackgroundId(post)) : null;
    const repostStoragePath = textMedia
      ? textMedia.storagePath
      : buildRepostStoragePath(post.id, isVideo);
    const repostImageUrl = textMedia ? textMedia.imageUrl : post.imageUrl;
    const baseRepostCaption = buildRepostCaption(
      { authorUsername: post.authorUsername, authorName: post.authorName },
      post.caption,
      SOCIAL_LIMITS.POST_CAPTION_MAX,
    );
    const trimmedNote = options?.note?.trim() ?? '';
    const baseCaption = trimmedNote
      ? clampSocialText(`${trimmedNote}\n\n${baseRepostCaption}`, SOCIAL_LIMITS.POST_CAPTION_MAX)
      : baseRepostCaption;
    const targetVisibility: PostVisibility = options?.visibility ?? 'public';
    const thumbUrl = isTextOnly
      ? null
      : post.thumbnailUrl || extractThumbnailFromCaption(post.caption).thumbnailUrl || null;
    const finalCaption = thumbUrl
      ? appendThumbnailTagToCaption(baseCaption, thumbUrl)
      : baseCaption;

    if (verifiedAuthUser) {
      const created = await createSocialPostInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: repostImageUrl,
        storagePath: repostStoragePath,
        caption: finalCaption,
        visibility: targetVisibility,
      });
      const createdWithThumb: SocialPost = thumbUrl ? { ...created, thumbnailUrl: thumbUrl } : created;
      setLivePosts((prev) => [createdWithThumb, ...prev]);
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      }));
      showToast(trimmedNote ? 'Shared to your feed!' : 'Reposted to your feed!');
      return;
    }

    const localPost: SocialPost = {
      id: `post-${Date.now()}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorUsername: state.profile.username,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      regionLabel: state.profile.country,
      imageUrl: repostImageUrl,
      thumbnailUrl: thumbUrl ?? undefined,
      storagePath: repostStoragePath,
      caption: finalCaption,
      visibility: targetVisibility,
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      socialPosts: [localPost, ...(prev.socialPosts ?? [])],
    }));
    showToast(trimmedNote ? 'Shared to your feed!' : 'Reposted to your feed!');
  };

  const handleSharePostToStory = async (post: SocialPost) => {
    if (isTextOnlyPost(post)) return;
    const isVideo = isVideoPostMedia(post.imageUrl, post.storagePath);
    const repostStoragePath = buildRepostStoragePath(post.id, isVideo);
    const caption = buildRepostCaption(
      { authorUsername: post.authorUsername, authorName: post.authorName },
      post.caption,
      SOCIAL_LIMITS.STATUS_CAPTION_MAX,
    );

    if (verifiedAuthUser) {
      const created = await createImageStatusInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: post.imageUrl,
        storagePath: repostStoragePath,
        caption,
        visibility: 'public',
      });
      setLiveStatuses((prev) => [...prev, created]);
      showToast('Added to your story!');
      return;
    }

    const now = Date.now();
    const localStatus: ImageStatus = {
      id: `st-${now}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      imageUrl: post.imageUrl,
      storagePath: repostStoragePath,
      caption,
      visibility: 'public',
      viewsCount: 0,
      createdAtMs: now,
      expiresAtMs: now + STATUS_LIFETIME_MS,
    };
    setState((prev) => ({
      ...prev,
      socialStatuses: [...(prev.socialStatuses ?? []), localStatus],
    }));
    showToast('Added to your story!');
  };

  const handleRepostStatusToStory = async (status: ImageStatus) => {
    const isVideo = isVideoPostMedia(status.imageUrl, status.storagePath);
    const repostStoragePath = buildRepostStoragePath(status.id, isVideo);
    const caption = buildRepostCaption(
      { authorName: status.authorName },
      status.caption,
      SOCIAL_LIMITS.STATUS_CAPTION_MAX,
    );

    if (verifiedAuthUser) {
      const created = await createImageStatusInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: status.imageUrl,
        storagePath: repostStoragePath,
        caption,
        visibility: 'public',
      });
      setLiveStatuses((prev) => [...prev, created]);
      showToast('Added to your story!');
      return;
    }

    const now = Date.now();
    const localStatus: ImageStatus = {
      id: `st-${now}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      imageUrl: status.imageUrl,
      storagePath: repostStoragePath,
      caption,
      visibility: 'public',
      viewsCount: 0,
      createdAtMs: now,
      expiresAtMs: now + STATUS_LIFETIME_MS,
    };
    setState((prev) => ({
      ...prev,
      socialStatuses: [...(prev.socialStatuses ?? []), localStatus],
    }));
    showToast('Added to your story!');
  };

  const handleRepostStatusToFeed = async (status: ImageStatus) => {
    const isVideo = isVideoPostMedia(status.imageUrl, status.storagePath);
    const repostStoragePath = buildRepostStoragePath(status.id, isVideo);
    const caption = buildRepostCaption(
      { authorName: status.authorName },
      status.caption,
      SOCIAL_LIMITS.POST_CAPTION_MAX,
    );

    if (verifiedAuthUser) {
      const created = await createSocialPostInFirestore({
        authorUid: verifiedAuthUser.uid,
        profile: state.profile,
        imageUrl: status.imageUrl,
        storagePath: repostStoragePath,
        caption,
        visibility: 'public',
      });
      setLivePosts((prev) => [created, ...prev]);
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      }));
      showToast('Shared to your feed!');
      return;
    }

    const localPost: SocialPost = {
      id: `post-${Date.now()}`,
      authorUid: 'local-self',
      authorName: state.profile.displayName,
      authorUsername: state.profile.username,
      authorInitials: state.profile.avatarInitials,
      avatarColor: state.profile.avatarColor,
      authorPhotoURL: state.profile.photoURL,
      regionLabel: state.profile.country,
      imageUrl: status.imageUrl,
      storagePath: repostStoragePath,
      caption,
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, postsCount: (prev.profile.postsCount ?? 0) + 1 },
      socialPosts: [localPost, ...(prev.socialPosts ?? [])],
    }));
    showToast('Shared to your feed!');
  };

  const handleLoadStatusViewers = async (statusId: string): Promise<StatusViewerEntry[]> => {
    if (!verifiedAuthUser) return [];
    try {
      return await fetchStatusViewers(statusId);
    } catch {
      return [];
    }
  };

  const handleUpdateProfile = async (next: UserProfile): Promise<string | boolean> => {
    const normalizedLocal: UserProfile = {
      ...next,
      photoURL: next.photoURL === '' ? undefined : next.photoURL,
      coverPhotoURL: next.coverPhotoURL === '' ? undefined : next.coverPhotoURL,
    };

    if (verifiedAuthUser) {
      if (!auth.currentUser) {
        const msg = 'Your session expired. Please log in again to sync to Firebase.';
        setState((prev) => ({ ...prev, profile: normalizedLocal }));
        showToast(msg, 'warning');
        return msg;
      }
      try {
        const savedHandle = await saveUserAccountAndProfile(
          verifiedAuthUser,
          next,
          hasRemoteProfileDocRef.current,
          syncedUsernameRef.current,
        );
        hasRemoteProfileDocRef.current = true;
        syncedUsernameRef.current = savedHandle;
        setState((prev) => ({
          ...prev,
          profile: { ...normalizedLocal, username: savedHandle },
        }));
        showToast('Profile and preferences synced to Firebase.');
        return true;
      } catch (error) {
        const msg = formatFirebaseErrorMessage(error, 'Saved locally, but Firebase sync failed.');
        console.error(error);
        setState((prev) => ({ ...prev, profile: normalizedLocal }));
        showToast(msg, 'warning');
        return msg;
      }
    }
    setState((prev) => ({ ...prev, profile: normalizedLocal }));
    showToast('Profile and preferences saved.');
    return true;
  };

  const handleResetApp = () => {
    callSession.endCall(true);
    setPendingPermission(null);
    if (verifiedAuthUser && hasRemoteProfileDocRef.current) {
      const uid = verifiedAuthUser.uid;
      const username = syncedUsernameRef.current;
      void deleteUserAccountData(uid, username)
        .then(() => signOutFromFirebase())
        .catch((err) => console.error(err));
    } else if (authUser) {
      void signOutFromFirebase().catch(() => {});
    }
    hasRemoteProfileDocRef.current = false;
    syncedUsernameRef.current = undefined;
    setAuthUser(null);
    setRemoteUsers([]);
    setFriendRequests([]);
    setFriendships([]);
    setBlockedRecords([]);
    setLiveThreads([]);
    setLiveMessagesByThread({});
    setLiveDraftConversations([]);
    setLivePollVotes([]);
    setLiveDailyNotes([]);
    setLiveMemberships([]);
    setSelfJoinedCommunityIds([]);
    setLiveRooms([]);
    setLiveRoomMessagesByRoom({});
    setLiveTwoTruths([]);
    setLiveSafetyReports([]);
    window.localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_APP_STATE);
    setProfileOpen(false);
    setActiveTab('home');
    setActiveGame(null);
    setActiveRoomId(null);
    setActiveConversationId(null);
    setAuthInitialMode('login');
    setAuthScreenOpen(true);
    showToast('Account and local data cleared.', 'info');
  };

  const handleCallPerson = async (person: Person, mode: CallMode) => {
    const targetUid = person.uid ?? person.id;
    const isBlocked = effectiveBlockedIds.includes(targetUid);
    const isFriend = Boolean(person.isFriend) || liveFriendUids.includes(targetUid);

    let remoteCallsAllowedFrom = remoteUsers.find((u) => u.uid === targetUid)?.callsAllowedFrom;
    if (verifiedAuthUser && person.uid && !remoteCallsAllowedFrom) {
      const fetched = await fetchUserDocByUid(person.uid);
      remoteCallsAllowedFrom = fetched?.callsAllowedFrom;
    }

    const eligibility = canCallRemotePerson({
      personName: person.name,
      isFriend,
      isBlocked,
      selfCallsAllowedFrom: state.profile.privacy.callsAllowedFrom,
      remoteCallsAllowedFrom,
    });
    if (!eligibility.allowed) {
      showToast(eligibility.reason || 'Calls are currently unavailable.', 'warning');
      return;
    }

    const existingConv = effectiveConversations.find((c) => c.personId === targetUid);

    startOrPromptCall({
      channelId:
        verifiedAuthUser && person.uid
          ? `call:pending_${person.uid}`
          : existingConv
            ? `dm:${existingConv.id}`
            : `dm:c-${person.id}`,
      title: person.name,
      mode,
      kind: 'direct',
      personId: targetUid,
      targetUid: person.uid,
      targetName: person.name,
      targetInitials: person.initials,
      targetColor: person.avatarColor,
      targetPhotoURL: person.photoURL,
      ringPeer: true,
    });
  };

  const handleRequestDirectCall = (conversation: Conversation, mode: CallMode) => {
    const matchedPerson = effectivePeople.find(
      (p) => p.id === conversation.personId || p.uid === conversation.personId,
    );
    const isBlocked = effectiveBlockedIds.includes(conversation.personId);
    const eligibility = canStartDirectCall(
      conversation,
      state.profile.privacy.callsAllowedFrom,
      isBlocked,
    );
    if (!eligibility.allowed) {
      showToast(eligibility.reason || 'Calls are currently unavailable.', 'warning');
      return;
    }

    if (verifiedAuthUser) {
      const targetUid = matchedPerson?.uid ?? conversation.personId;
      const remoteDoc = remoteUsers.find((u) => u.uid === targetUid);
      const remoteEligibility = canCallRemotePerson({
        personName: conversation.personName,
        isFriend: Boolean(matchedPerson?.isFriend) || liveFriendUids.includes(targetUid),
        isBlocked,
        selfCallsAllowedFrom: state.profile.privacy.callsAllowedFrom,
        remoteCallsAllowedFrom: remoteDoc?.callsAllowedFrom,
      });
      if (!remoteEligibility.allowed) {
        showToast(remoteEligibility.reason || 'Calls are currently unavailable.', 'warning');
        return;
      }
    }

    startOrPromptCall({
      channelId: `dm:${conversation.id}`,
      title: conversation.personName,
      mode,
      kind: 'direct',
      personId: conversation.personId,
      targetUid: matchedPerson?.uid ?? (verifiedAuthUser ? conversation.personId : undefined),
      targetName: conversation.personName,
      targetInitials: conversation.personInitials,
      targetColor: conversation.avatarColor,
      targetPhotoURL: matchedPerson?.photoURL,
      ringPeer: true,
    });
  };

  const handleRequestGroupCall = (
    room: Room,
    mode: CallMode,
    options?: { startMuted?: boolean },
  ) => {
    const selfUid = verifiedAuthUser?.uid ?? state.profile.uid;
    const isHost = room.hostUid
      ? Boolean(selfUid && room.hostUid === selfUid)
      : room.hostName === state.profile.displayName;
    startOrPromptCall({
      channelId: `room:${room.id}`,
      title: room.title,
      mode,
      kind: 'group',
      isHost,
      startMuted: options?.startMuted ?? true,
    });
  };

  const handleRequestGroupCallRef = useRef(handleRequestGroupCall);
  handleRequestGroupCallRef.current = handleRequestGroupCall;
  const effectiveRoomsRef = useRef(effectiveRooms);
  effectiveRoomsRef.current = effectiveRooms;

  const handleInviteFriendsToRoom = async (
    room: Room,
    friendUids: string[],
    withCallRing: boolean,
  ) => {
    const uniqueUids = Array.from(
      new Set(friendUids.map((id) => id.trim()).filter(Boolean)),
    ).slice(0, 10);
    if (uniqueUids.length === 0) return;

    if (!verifiedAuthUser) {
      showToast(`Invited ${uniqueUids.length} friend${uniqueUids.length === 1 ? '' : 's'} to ${room.title}!`);
      return;
    }

    const actorName = state.profile.displayName.trim() || 'Friend';
    const actorInitials = state.profile.avatarInitials || actorName.slice(0, 2).toUpperCase();
    const actorColor = state.profile.avatarColor || '#6C4CF1';
    const actorPhotoURL = state.profile.photoURL;
    const callLabel = `${actorName} • ${room.title}`.slice(0, 40);
    const inviteCallId = `roominv_${Date.now().toString(36)}`;
    const targetRoomUrl = `/?tab=rooms&roomId=${encodeURIComponent(room.id)}`;

    await Promise.allSettled(
      uniqueUids.map(async (recipientUid) => {
        if (recipientUid === verifiedAuthUser.uid) return;
        await createUserNotification({
          recipientUid,
          actorUid: verifiedAuthUser.uid,
          actorName,
          actorUsername: state.profile.username,
          actorInitials,
          actorColor,
          actorPhotoURL,
          type: 'room_invite',
          targetId: room.id,
          snippet: room.title,
          skipPush: true,
        });
        if (withCallRing) {
          await sendServerWebPush(recipientUid, {
            type: 'incoming-call',
            callId: inviteCallId,
            channelId: `room:${room.id}`,
            mode: 'voice',
            callerName: callLabel,
            callerPhotoURL: actorPhotoURL,
          });
        } else {
          await sendServerWebPush(recipientUid, {
            type: 'activity',
            title: actorName,
            body: `Invited you to ${room.title}`.slice(0, 140),
            url: targetRoomUrl,
            icon: actorPhotoURL,
            tag: `roominv_${room.id.slice(0, 48)}`,
          });
        }
      }),
    );

    showToast(
      withCallRing
        ? `Sent room call invite to ${uniqueUids.length} friend${uniqueUids.length === 1 ? '' : 's'}!`
        : `Invited ${uniqueUids.length} friend${uniqueUids.length === 1 ? '' : 's'} to ${room.title}!`,
    );
  };

  const handleConfirmPermission = () => {
    if (!pendingPermission) return;
    const request = pendingPermission;
    setPendingPermission(null);
    markMediaAccessGranted(request.mode);
    void callSession.startCall(request);
  };

  const handleCopyInvite = (link: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(link)
        .then(() => showToast('Call invite link copied!'))
        .catch(() => showToast('Invite link is ready in your browser bar.', 'info'));
    } else {
      showToast('Invite link is ready in your browser bar.', 'info');
    }
  };

  const handleAcceptIncomingCall = () => {
    const incoming = callSession.incomingCall;
    if (!incoming) return;
    if (state.profile.privacy.callsAllowedFrom === 'nobody') {
      callSession.declineIncomingCall();
      showToast('Calls are disabled in your Privacy settings.', 'warning');
      return;
    }
    callSession.clearIncomingCall();
    const isGroup = incoming.channelId.startsWith('room:');
    startOrPromptCall({
      channelId: incoming.channelId,
      callId: incoming.callId,
      title: incoming.callerName,
      mode: incoming.mode,
      kind: isGroup ? 'group' : 'direct',
      targetUid: incoming.callerUid,
      targetName: incoming.callerName,
      targetInitials: incoming.callerInitials,
      targetColor: incoming.callerColor,
      targetPhotoURL: incoming.callerPhotoURL,
      offerSdp: incoming.offerSdp,
      startMuted: isGroup,
      ringPeer: false,
    });
  };

  const handleAcceptIncomingCallRef = useRef(handleAcceptIncomingCall);
  handleAcceptIncomingCallRef.current = handleAcceptIncomingCall;
  const declineIncomingCallRef = useRef(callSession.declineIncomingCall);
  declineIncomingCallRef.current = callSession.declineIncomingCall;

  // Show/dismiss Messenger-style OS/PWA incoming call notification & wake lock
  const incomingCallId = callSession.incomingCall?.callId;
  const incomingChannelId = callSession.incomingCall?.channelId;
  const incomingMode = callSession.incomingCall?.mode;
  const incomingCallerName = callSession.incomingCall?.callerName;
  const incomingCallerPhotoURL = callSession.incomingCall?.callerPhotoURL;
  const hasActiveCall = Boolean(callSession.activeCall);

  useEffect(() => {
    if (!incomingChannelId || !incomingMode || !incomingCallerName || hasActiveCall) {
      closeIncomingCallNotification();
      return;
    }
    void showIncomingCallNotification({
      callId: incomingCallId,
      channelId: incomingChannelId,
      mode: incomingMode,
      callerName: incomingCallerName,
      callerPhotoURL: incomingCallerPhotoURL,
    });
    return () => {
      closeIncomingCallNotification();
    };
  }, [
    incomingCallId,
    incomingChannelId,
    incomingMode,
    incomingCallerName,
    incomingCallerPhotoURL,
    hasActiveCall,
  ]);

  const handleSelectConversationRef = useRef(handleSelectConversation);
  handleSelectConversationRef.current = handleSelectConversation;

  // Re-sync push subscription once profile/friendships finish loading (recovers brand-new accounts)
  useEffect(() => {
    if (!authReady || !verifiedAuthUser || !state.onboardingComplete || !friendshipsLoaded) return;
    if (
      isNativeAndroidPushSupported() ||
      (typeof Notification !== 'undefined' && Notification.permission === 'granted')
    ) {
      void subscribeDeviceToWebPush(verifiedAuthUser.uid).catch(() => {});
    }
  }, [authReady, verifiedAuthUser, state.onboardingComplete, friendshipsLoaded]);

  // Execute Answer / Decline / Open tapped on a call notification while the app was closed
  useEffect(() => {
    const pending = pendingSwCallActionRef.current;
    if (!pending || !authReady || !verifiedAuthUser) return;
    if (pending.channelId?.startsWith('room:')) {
      if (pending.action === 'decline') {
        pendingSwCallActionRef.current = null;
        return;
      }
      const roomId = pending.channelId.slice(5);
      const room = effectiveRoomsRef.current.find((r) => r.id === roomId);
      if (room) {
        const action = pending.action;
        pendingSwCallActionRef.current = null;
        setActiveTab('rooms');
        setActiveRoomId(room.id);
        if (action === 'answer') {
          handleRequestGroupCallRef.current(room, 'voice', { startMuted: false });
        }
      }
      return;
    }
    if (pending.action === 'decline') {
      pendingSwCallActionRef.current = null;
      if (callSession.incomingCall?.callId === pending.callId) {
        declineIncomingCallRef.current();
      } else if (pending.callId && !pending.callId.startsWith('roominv_')) {
        void declineDirectCall(pending.callId, verifiedAuthUser.uid).catch(() => {});
      }
      return;
    }
    if (callSession.incomingCall?.callId === pending.callId) {
      const action = pending.action;
      pendingSwCallActionRef.current = null;
      if (action === 'answer') {
        handleAcceptIncomingCallRef.current();
      }
    }
  }, [authReady, verifiedAuthUser, callSession.incomingCall?.callId, liveRooms]);

  // Handle Answer / Decline tapped directly on the installed app notification banner
  useEffect(() => {
    return subscribeToSwCallActions((msg) => {
      if (msg.channelId?.startsWith('room:')) {
        if (msg.action === 'decline') return;
        const roomId = msg.channelId.slice(5);
        const room = effectiveRoomsRef.current.find((r) => r.id === roomId);
        setActiveTab('rooms');
        setActiveRoomId(roomId);
        if (room && msg.action === 'answer') {
          handleRequestGroupCallRef.current(room, 'voice', { startMuted: false });
        } else if (!room && msg.action === 'answer') {
          pendingSwCallActionRef.current = {
            action: 'answer',
            callId: msg.callId || '',
            channelId: msg.channelId,
          };
        }
        return;
      }
      if (msg.action === 'answer') {
        if (callSession.incomingCall?.callId === msg.callId || (!msg.callId && callSession.incomingCall)) {
          handleAcceptIncomingCallRef.current();
        } else if (msg.callId) {
          pendingSwCallActionRef.current = { action: 'answer', callId: msg.callId };
        }
      } else if (msg.action === 'decline') {
        if (callSession.incomingCall?.callId === msg.callId || (!msg.callId && callSession.incomingCall)) {
          declineIncomingCallRef.current();
        } else if (msg.callId && !msg.callId.startsWith('roominv_') && verifiedAuthUser?.uid) {
          void declineDirectCall(msg.callId, verifiedAuthUser.uid).catch(() => {});
        } else if (msg.callId && !msg.callId.startsWith('roominv_')) {
          pendingSwCallActionRef.current = { action: 'decline', callId: msg.callId };
        }
      }
    });
  }, [callSession.incomingCall?.callId, verifiedAuthUser?.uid]);

  // Immediately ring default MP3 in backgrounded tabs when Service Worker receives an incoming-call push
  // (bridges any Firestore listener throttling while the tab is minimized).
  const pushFallbackRingStopRef = useRef<(() => void) | null>(null);
  const pushFallbackRingTimerRef = useRef<number | null>(null);
  const pushFallbackCallIdRef = useRef<string | null>(null);
  const hasAnyCallStateRef = useRef(false);
  hasAnyCallStateRef.current = Boolean(callSession.incomingCall || callSession.activeCall);

  const stopPushFallbackRing = useCallback(() => {
    if (pushFallbackRingTimerRef.current !== null) {
      window.clearTimeout(pushFallbackRingTimerRef.current);
      pushFallbackRingTimerRef.current = null;
    }
    if (pushFallbackRingStopRef.current) {
      pushFallbackRingStopRef.current();
      pushFallbackRingStopRef.current = null;
    }
    pushFallbackCallIdRef.current = null;
  }, []);

  useEffect(() => {
    if (callSession.incomingCall || callSession.activeCall) {
      stopPushFallbackRing();
    }
  }, [callSession.incomingCall, callSession.activeCall, stopPushFallbackRing]);

  useEffect(() => {
    const unsubPush = subscribeToSwIncomingCallPush((msg) => {
      if (msg.type === 'cancelled') {
        if (!msg.callId || !pushFallbackCallIdRef.current || pushFallbackCallIdRef.current === msg.callId) {
          stopPushFallbackRing();
        }
        return;
      }
      if (hasAnyCallStateRef.current) return;
      if (pushFallbackRingStopRef.current && pushFallbackCallIdRef.current === msg.callId) {
        return;
      }
      stopPushFallbackRing();
      pushFallbackCallIdRef.current = msg.callId;
      pushFallbackRingStopRef.current = startRingtoneLoop('ring-incoming');
      pushFallbackRingTimerRef.current = window.setTimeout(() => {
        stopPushFallbackRing();
      }, 35000);
    });
    const unsubActions = subscribeToSwCallActions(() => {
      stopPushFallbackRing();
    });
    return () => {
      unsubPush();
      unsubActions();
      stopPushFallbackRing();
    };
  }, [stopPushFallbackRing]);

  // Open the exact chat when a user taps a message notification
  useEffect(() => {
    return subscribeToSwMessageOpen((conversationId) => {
      setActiveTab('inbox');
      if (conversationId) {
        handleSelectConversationRef.current(conversationId);
        closeMessageNotifications(conversationId);
      }
    });
  }, []);

  // Open the exact room or tab when a user taps an activity notification (e.g. room invite)
  useEffect(() => {
    return subscribeToSwUrlOpen((rawUrl) => {
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        const tab = parsed.searchParams.get('tab');
        const roomId = parsed.searchParams.get('roomId');
        if (tab === 'rooms' || roomId) {
          setActiveTab('rooms');
          if (roomId) setActiveRoomId(roomId);
        } else if (tab === 'inbox') {
          setActiveTab('inbox');
        } else if (tab === 'reels') {
          setActiveTab('reels');
        } else {
          setActiveTab('home');
        }
      } catch {
        setActiveTab('home');
      }
    });
  }, []);

  const activeDirectConversation =
    callSession.activeCall?.kind === 'direct'
      ? effectiveConversations.find((c) => `dm:${c.id}` === callSession.activeCall?.channelId) ?? null
      : null;

  // Capture client runtime errors for Admin System Health (no credentials stored)
  useEffect(() => {
    const onErr = (ev: ErrorEvent) => recordRuntimeError('window', ev.message || ev.error);
    const onRej = (ev: PromiseRejectionEvent) => recordRuntimeError('promise', ev.reason);
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);

  // Resolve staff RBAC role and fetch system banner once verified user signs in
  useEffect(() => {
    let active = true;
    if (!verifiedAuthUser) {
      setIsStaffAccount(false);
      setSystemNotice(null);
      return;
    }
    void resolveAdminActor(verifiedAuthUser)
      .then((actor) => {
        if (active) setIsStaffAccount(Boolean(actor));
      })
      .catch(() => {
        if (active) setIsStaffAccount(false);
      });
    void fetchSystemSettings()
      .then((cfg) => {
        if (!active || !cfg) return;
        const banner = cfg.announcementBanner.trim();
        if (banner || cfg.maintenanceMode) {
          setSystemNotice({ banner, maintenance: cfg.maintenanceMode });
        } else {
          setSystemNotice(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [verifiedAuthUser?.uid, verifiedAuthUser?.email, verifiedAuthUser?.emailVerified]);

  const handleExitAdmin = useCallback(() => {
    setAdminMode(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.pathname === '/admin') url.pathname = '/';
      url.searchParams.delete('admin');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);

  if (adminMode) {
    return (
      <AdminDashboard
        authUser={verifiedAuthUser}
        authReady={authReady}
        onExit={handleExitAdmin}
        onGoogleSignIn={handleGoogleSignIn}
      />
    );
  }

  if (verifiedAuthUser && !isStaffAccount && accountRestriction) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#F8F7FC] px-4 py-10 text-[#201C2B]">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#E7E3F3] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0F0] text-[#D93D43]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold">
                {accountRestriction.status === 'banned'
                  ? 'Account permanently banned'
                  : 'Account temporarily suspended'}
              </h1>
              <p className="text-xs text-[#716D7D]">
                {accountRestriction.status === 'suspended' && accountRestriction.untilMs
                  ? `Until ${new Date(accountRestriction.untilMs).toLocaleString()}`
                  : 'Community guidelines enforcement'}
              </p>
            </div>
          </div>

          {accountRestriction.reason && (
            <div className="rounded-2xl border border-[#F5C5C7] bg-[#FFF4F4] p-3.5 text-sm text-[#9E262B]">
              {accountRestriction.reason}
            </div>
          )}

          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (appealMessage.trim().length < 10) {
                setAppealStatus('Please explain your appeal in at least 10 characters.');
                return;
              }
              setAppealBusy(true);
              setAppealStatus(null);
              try {
                await submitSupportTicket({
                  userUid: verifiedAuthUser.uid,
                  userName: state.profile.displayName || verifiedAuthUser.displayName || 'Member',
                  userEmail: verifiedAuthUser.email || '',
                  category: 'ban_appeal',
                  subject: `Appeal: ${accountRestriction.status} account`,
                  message: appealMessage.trim(),
                });
                setAppealMessage('');
                setAppealStatus('Your appeal has been submitted to the moderation team.');
              } catch {
                setAppealStatus('Could not send appeal right now. Please try again later.');
              } finally {
                setAppealBusy(false);
              }
            }}
          >
            <label htmlFor="appeal-textarea" className="block text-sm font-semibold text-[#201C2B]">
              Submit an appeal
            </label>
            <textarea
              id="appeal-textarea"
              rows={3}
              maxLength={1200}
              value={appealMessage}
              onChange={(e) => setAppealMessage(e.target.value)}
              placeholder="Tell our team why this decision should be reviewed…"
              className="w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 py-2 text-sm text-[#201C2B]"
            />
            {appealStatus && <p className="text-xs font-medium text-[#524E5E]">{appealStatus}</p>}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={appealBusy}
                className="min-h-[42px] flex-1 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
              >
                {appealBusy ? 'Sending…' : 'Send appeal'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[42px] rounded-xl border border-[#DDD7EE] px-4 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                Sign out
              </button>
            </div>
          </form>
        </div>
        <ToastStack toasts={toasts} />
      </div>
    );
  }

  if (authScreenOpen || (authUser && !authUser.emailVerified)) {
    return (
      <>
        <AuthView
          authUser={authUser}
          authBusy={authBusy}
          authError={authError}
          initialMode={authInitialMode}
          canReturnToApp={Boolean(state.onboardingComplete && (!authUser || authUser.emailVerified))}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onSendPasswordReset={handleSendPasswordReset}
          onGoogleSignIn={handleGoogleSignIn}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={handleSignOut}
          onContinueGuest={handleContinueGuest}
          onBackToApp={() => setAuthScreenOpen(false)}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  if (!state.onboardingComplete) {
    return (
      <>
        <OnboardingView
          initialProfile={state.profile}
          authUser={verifiedAuthUser}
          authReady={authReady}
          authBusy={authBusy}
          authError={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onOpenAuthPage={() => handleOpenAuthPage('login')}
          onSignOut={handleSignOut}
          onComplete={handleOnboardingComplete}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  return (
    <div className="min-h-dvh w-full bg-[#F8F7FC] text-[#201C2B] flex">
      {/* Desktop sidebar rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:bg-[#F8F7FC] lg:px-4 lg:py-5">
        <div className="flex items-center justify-between gap-2 px-1 pb-6">
          <OrbitLogo />
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications (${countUnreadNotifications(liveNotifications)} unread)`}
              data-testid="desktop-notifications-button"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1] transition-colors"
            >
              <Bell className="h-[19px] w-[19px]" aria-hidden="true" />
              {countUnreadNotifications(liveNotifications) > 0 && (
                <span className="unread-badge-pulse absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-bold text-white tabular-nums">
                  {countUnreadNotifications(liveNotifications)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('inbox')}
              aria-label={unreadTotal > 0 ? `Open inbox (${unreadTotal} unread)` : 'Open inbox'}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1] transition-colors"
            >
              <MessageCircle className="h-[19px] w-[19px]" aria-hidden="true" />
              {unreadTotal > 0 && (
                <span className="unread-badge-pulse absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadTotal}
                </span>
              )}
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[46px] w-full items-center justify-between rounded-[14px] px-3.5 text-[15px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                    : 'text-[#524E5E] hover:bg-[#F8F7FC] hover:text-[#201C2B]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {label}
                </span>
                {id === 'inbox' && unreadTotal > 0 && (
                  <span
                    aria-label={`${unreadTotal} unread messages`}
                    className="relative unread-badge-pulse inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6B70] px-1.5 text-xs font-semibold text-white tabular-nums"
                  >
                    {unreadTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#EFEBF9] pt-4 space-y-2">
          <PWAInstallButton fullWidth className="mb-2" />
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left hover:bg-[#F3F0FF] transition-colors"
          >
            <span className="relative shrink-0">
              <Avatar
                initials={state.profile.avatarInitials}
                color={state.profile.avatarColor}
                photoUrl={state.profile.photoURL}
                size="sm"
                alt={state.profile.displayName}
              />
              {liveSplitRequests.incomingPending.length > 0 && (
                <span
                  aria-label={`${liveSplitRequests.incomingPending.length} friend requests`}
                  className="unread-badge-pulse unread-badge-pulse-purple absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6C4CF1] px-1 text-[10px] font-bold text-white tabular-nums"
                >
                  {liveSplitRequests.incomingPending.length}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-[#201C2B]">
                {state.profile.displayName}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#716D7D]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2BAE7B]" aria-hidden="true" />
                {verifiedAuthUser ? 'Settings · Profile' : 'Settings & Safety'}
              </span>
            </span>
          </button>
          {verifiedAuthUser ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={authBusy}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#E7E3F3] bg-[#F8F7FC] px-3 text-xs font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B] disabled:opacity-60 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Log out / Switch account
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenAuthPage('login')}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#6C4CF1]/30 bg-[#F3F0FF] px-3 text-xs font-semibold text-[#6C4CF1] hover:bg-[#E8E2FF] transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Log in / Switch account
            </button>
          )}
        </div>
      </aside>

      {/* Main content area */}
      <div
        className={`flex min-h-dvh min-w-0 flex-1 flex-col lg:pt-0 lg:pl-64 ${
          (activeTab === 'inbox' && activeConversationId) || activeTab === 'reels'
            ? 'pt-0'
            : 'pt-[calc(3.25rem+env(safe-area-inset-top))]'
        }`}
      >
        {/* Fixed safe-area mobile top bar (hidden in full-screen chat & Reels on mobile) */}
        <header
          className={`fixed top-0 left-0 right-0 z-30 bg-[#F8F7FC] pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:hidden ${
            (activeTab === 'inbox' && activeConversationId) || activeTab === 'reels' ? 'hidden' : ''
          }`}
        >
          <div className="flex h-13 items-center justify-between gap-2 px-3 sm:px-4">
          <OrbitLogo size="sm" />
          <div className="flex items-center gap-0.5">
            <PWAInstallButton compact className="mr-1.5" />
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications (${countUnreadNotifications(liveNotifications)} unread)`}
              data-testid="mobile-notifications-button"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5 active:scale-95 transition"
            >
              <Bell className="h-[21px] w-[21px]" aria-hidden="true" />
              {countUnreadNotifications(liveNotifications) > 0 && (
                <span className="unread-badge-pulse absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-bold text-white tabular-nums">
                  {countUnreadNotifications(liveNotifications)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('inbox')}
              aria-label={unreadTotal > 0 ? `Open inbox (${unreadTotal} unread)` : 'Open inbox'}
              data-testid="mobile-chat-button"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5 active:scale-95 transition"
            >
              <MessageCircle className="h-[21px] w-[21px]" aria-hidden="true" />
              {unreadTotal > 0 && (
                <span className="unread-badge-pulse absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadTotal}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Open profile and settings"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full active:scale-95 transition"
            >
              <Avatar
                initials={state.profile.avatarInitials}
                color={state.profile.avatarColor}
                photoUrl={state.profile.photoURL}
                size="sm"
                alt={state.profile.displayName}
              />
              {liveSplitRequests.incomingPending.length > 0 && (
                <span
                  aria-label={`${liveSplitRequests.incomingPending.length} friend requests`}
                  className="unread-badge-pulse unread-badge-pulse-purple absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6C4CF1] px-1 text-[10px] font-bold text-white tabular-nums"
                >
                  {liveSplitRequests.incomingPending.length}
                </span>
              )}
            </button>
          </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full min-w-0 max-w-6xl flex-1 ${
            activeTab === 'reels'
              ? 'p-0 lg:px-8 lg:py-6'
              : activeTab === 'inbox' && activeConversationId
                ? 'p-0 lg:px-10 lg:py-8 lg:pb-10'
                : activeTab === 'home'
                  ? 'pt-0.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 sm:pt-2 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-10 lg:pt-3 lg:pb-10'
                  : 'pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 sm:py-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-10 lg:py-8 lg:pb-10'
          }`}
        >
          {systemNotice &&
            !systemNoticeDismissed &&
            !(activeTab === 'inbox' && activeConversationId) &&
            activeTab !== 'reels' && (
              <div
                role="status"
                className={`mb-3 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                  systemNotice.maintenance
                    ? 'border-[#F5C5C7] bg-[#FFF4F4] text-[#9E262B]'
                    : 'border-[#C9C1F6] bg-[#F3F0FF] text-[#3E2C8A]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="font-medium leading-snug">
                    {systemNotice.maintenance
                      ? systemNotice.banner ||
                        'Scheduled maintenance is currently in progress. Some features may be limited.'
                      : systemNotice.banner}
                  </p>
                </div>
                {!systemNotice.maintenance && (
                  <button
                    type="button"
                    aria-label="Dismiss announcement"
                    onClick={() => setSystemNoticeDismissed(true)}
                    className="rounded-lg p-1 opacity-75 hover:opacity-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          {!(activeTab === 'inbox' && activeConversationId) && activeTab !== 'reels' && (
            <NotificationOptInBanner
              uid={verifiedAuthUser?.uid}
              onEnabled={() => showToast('Notifications, microphone & camera ready!')}
            />
          )}
          {activeTab === 'reels' && (
            <ReelsView
              profile={state.profile}
              posts={effectiveSocialPosts}
              likedPostIds={effectiveLikedPostIds}
              commentsByPostId={state.commentsByPostId ?? {}}
              friends={effectivePeople.filter(
                (p) =>
                  (p.isFriend || liveFriendUids.includes(p.uid ?? p.id)) &&
                  !effectiveBlockedIds.includes(p.uid ?? p.id),
              )}
              selfUid={verifiedAuthUser?.uid}
              isLiveMode={Boolean(verifiedAuthUser)}
              loadingPosts={verifiedAuthUser ? loadingLivePosts : hideSeedData}
              hasMorePosts={Boolean(verifiedAuthUser) && hasMoreLivePosts}
              loadingMorePosts={loadingMoreLivePosts}
              onLoadMorePosts={() => void handleLoadMorePosts()}
              onCreatePost={handleCreatePost}
              onDeletePost={handleDeletePost}
              onToggleLike={handleToggleLikePost}
              onAddComment={handleAddPostComment}
              onDeleteComment={handleDeletePostComment}
              onSharePostToPerson={handleSharePostToPerson}
              onRepostPost={handleRepostPost}
              onSharePostToStory={handleSharePostToStory}
              onNotify={(msg) => showToast(msg)}
              onReportPost={(post) =>
                setReportTarget({ type: 'post', id: post.id, name: `${post.authorName}’s reel` })
              }
              focusReelId={focusReelTarget?.reelId ?? null}
              focusOpenComments={Boolean(focusReelTarget?.openComments)}
              onConsumeFocusReel={() => setFocusReelTarget(null)}
            />
          )}
          {activeTab === 'home' && (
            <HomeView
              profile={state.profile}
              people={effectivePeople}
              communities={effectiveCommunities}
              joinedCommunityIds={effectiveJoinedCommunityIds}
              rooms={effectiveRooms}
              blockedIds={effectiveBlockedIds}
              dailyPollOptions={effectiveDailyPollOptions}
              dailyPollVoteId={effectiveDailyPollVoteId}
              dailyPromptReplies={effectiveDailyPromptReplies}
              selfUid={verifiedAuthUser?.uid}
              isLiveMode={Boolean(verifiedAuthUser)}
              loadingPeople={verifiedAuthUser ? loadingRemoteUsers : hideSeedData}
              incomingRequests={liveSplitRequests.incomingPending}
              outgoingRequestUids={liveOutgoingUids}
              friendUids={liveFriendUids}
              posts={effectiveSocialPosts}
              likedPostIds={effectiveLikedPostIds}
              commentsByPostId={state.commentsByPostId ?? {}}
              statusGroups={effectiveStatusGroups}
              loadingPosts={verifiedAuthUser ? loadingLivePosts : hideSeedData}
              hasMorePosts={Boolean(verifiedAuthUser) && hasMoreLivePosts}
              loadingMorePosts={loadingMoreLivePosts}
              onLoadMorePosts={() => void handleLoadMorePosts()}
              onCreatePost={handleCreatePost}
              onUpdatePost={handleUpdatePost}
              onDeletePost={handleDeletePost}
              onToggleLike={handleToggleLikePost}
              onAddComment={handleAddPostComment}
              onDeleteComment={handleDeletePostComment}
              onSharePostToPerson={handleSharePostToPerson}
              onReportPost={(post) =>
                setReportTarget({ type: 'post', id: post.id, name: `${post.authorName}’s post` })
              }
              onPublishStatus={handlePublishStatus}
              onRecordStatusView={handleRecordStatusView}
              onDeleteStatus={handleDeleteStatus}
              onLoadStatusViewers={handleLoadStatusViewers}
              onReplyToStatus={handleReplyToStatus}
              onRepostPost={handleRepostPost}
              onSharePostToStory={handleSharePostToStory}
              onNotify={(msg) => showToast(msg)}
              onRepostStatusToStory={handleRepostStatusToStory}
              onRepostStatusToFeed={handleRepostStatusToFeed}
              onRefreshPeople={() => void loadRemoteDirectory()}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onRejectFriendRequest={handleRejectFriendRequest}
              onCancelFriendRequest={handleCancelFriendRequest}
              onNavigate={handleNavigate}
              onStartGame={handleStartGame}
              onVoteDailyPoll={handleVoteDailyPoll}
              onSubmitDailyReply={handleSubmitDailyReply}
              onToggleJoinCommunity={handleToggleJoinCommunity}
              onOpenRoomPreview={(room) => setPreviewRoom(room)}
              onMessagePerson={handleMessagePerson}
              onCallPerson={(person, mode) => void handleCallPerson(person, mode)}
              onOpenProfile={() => setProfileOpen(true)}
              openStoryAuthorUid={openStoryAuthorUid}
              onConsumeOpenStory={() => setOpenStoryAuthorUid(null)}
              focusPostId={focusPostTarget?.postId ?? null}
              focusOpenComments={Boolean(focusPostTarget?.openComments)}
              focusOpenLikes={Boolean(focusPostTarget?.openLikes)}
              onConsumeFocusPost={() => setFocusPostTarget(null)}
              focusFriendRequests={focusFriendRequests}
              onConsumeFocusFriendRequests={() => setFocusFriendRequests(false)}
              onMentionClick={(username) => {
                const match = effectivePeople.find(
                  (p) => (p.username ?? '').toLowerCase() === username.toLowerCase(),
                );
                if (match) {
                  handleMessagePerson(match);
                } else {
                  showToast(`@${username}`, 'info');
                }
              }}
            />
          )}

          {activeTab === 'explore' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigate('home')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7E3F3] bg-white px-3.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                >
                  <ArrowLeft className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  Back to Home
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7E3F3] bg-white px-3.5 text-xs font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                >
                  Settings
                </button>
              </div>
              <ExploreView
              people={effectivePeople}
              communities={effectiveCommunities}
              joinedCommunityIds={effectiveJoinedCommunityIds}
              blockedIds={effectiveBlockedIds}
              selfUid={verifiedAuthUser?.uid}
              isLiveMode={Boolean(verifiedAuthUser)}
              loadingPeople={Boolean(verifiedAuthUser) && loadingRemoteUsers}
              peopleError={verifiedAuthUser ? remoteUsersError : null}
              incomingRequests={liveSplitRequests.incomingPending}
              outgoingRequestUids={liveOutgoingUids}
              friendUids={liveFriendUids}
              onRefreshPeople={() => void loadRemoteDirectory()}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onRejectFriendRequest={handleRejectFriendRequest}
              onCancelFriendRequest={handleCancelFriendRequest}
              onRemoveFriend={handleRemoveFriend}
              onInviteToGame={handleInviteToGame}
              onMessagePerson={handleMessagePerson}
              onCallPerson={(person, mode) => void handleCallPerson(person, mode)}
              onToggleJoinCommunity={handleToggleJoinCommunity}
              onOpenCommunityRoom={handleOpenCommunityRoom}
              onBlockPerson={(person) => handleBlockPerson(person.uid ?? person.id, person.name)}
              onReportPerson={(person) =>
                setReportTarget({ type: 'person', id: person.uid ?? person.id, name: person.name })
              }
            />
            </div>
          )}

          {activeTab === 'play' && (
            <PlayView
              activeGame={activeGame}
              profile={state.profile}
              people={effectivePeople}
              friendUids={liveFriendUids}
              blockedIds={effectiveBlockedIds}
              twoTruthsItems={effectiveTwoTruthsItems}
              activeGameSession={activeGameSession}
              invitedGameSessions={invitedGameSessions}
              pendingGameInvites={pendingGameInvites}
              activeFriendOpponent={activeFriendOpponent}
              selfUid={verifiedAuthUser?.uid}
              onSelectGame={(gameId) => {
                setOutgoingInviteSessionIds([]);
                setDirectActiveSession(null);
                setActiveGameSessionId(null);
                setActiveFriendOpponent(null);
                setActiveGame(gameId);
              }}
              onInviteFriendToGame={handleInviteToGame}
              onInviteFriendsToGame={handleInviteMultipleToGame}
              onAcceptGameInvite={handleAcceptGameInvite}
              onDeclineGameInvite={handleDeclineGameInvite}
              onExitGameArena={handleExitGameArena}
              onRematchGame={handleRematchGame}
              onPlayGameSolo={handlePlayGameSolo}
              onQuizComplete={handleQuizComplete}
              onDrawShared={handleDrawShared}
              onDrawGuessMatch={(word) =>
                triggerConfetti('game-win', `Draw & Guess match: ${word}`)
              }
              onAddTwoTruths={handleAddTwoTruths}
              onTwoTruthsGuess={handleTwoTruthsGuess}
              onFindPlayers={() => handleNavigate('explore')}
            />
          )}

          {activeTab === 'rooms' && (
            <RoomsView
              rooms={effectiveRooms}
              profile={state.profile}
              activeRoomId={activeRoomId}
              previewRoom={previewRoom}
              activeCall={callSession.activeCall}
              callParticipants={callSession.participants}
              selfId={callSession.selfId}
              callPaused={callSession.paused}
              audioEnabled={callSession.audioEnabled}
              videoEnabled={callSession.videoEnabled}
              handRaised={callSession.handRaised}
              speakerOn={callSession.speakerOn}
              cameraFacing={callSession.cameraFacing}
              switchingCamera={callSession.switchingCamera}
              elapsedSeconds={callSession.elapsedSeconds}
              mediaNotice={callSession.mediaNotice}
              canRetryConnection={callSession.canRetryConnection}
              localStream={callSession.localStream}
              remoteStreams={callSession.remoteStreams}
              remoteRelayVideoFrames={callSession.remoteRelayVideoFrames}
              relayAudioBlocked={callSession.relayAudioBlocked}
              onUnlockAudio={callSession.unlockAudioOutput}
              onRetryConnection={() => void callSession.retryCallConnection()}
              onSetPreviewRoom={setPreviewRoom}
              onJoinRoom={handleJoinRoom}
              onLeaveRoom={() => setActiveRoomId(null)}
              onSendRoomMessage={handleSendRoomMessage}
              onReportRoom={(room) =>
                setReportTarget({ type: 'room', id: room.id, name: room.title })
              }
              onRequestGroupCall={handleRequestGroupCall}
              onCreateRoom={handleCreateRoom}
              onDeleteRoom={handleDeleteRoom}
              currentUid={verifiedAuthUser?.uid ?? state.profile.uid}
              onLeaveGroupCall={() => callSession.endCall()}
              onToggleAudio={() => void callSession.toggleAudio()}
              onToggleVideo={() => void callSession.toggleVideo()}
              onSwitchCamera={() => void callSession.switchCamera()}
              onToggleHand={callSession.toggleHandRaised}
              onToggleSpeaker={callSession.toggleSpeaker}
              onModerateCall={callSession.moderateParticipant}
              onCopyInvite={handleCopyInvite}
              friends={effectivePeople.filter(
                (p) =>
                  (p.isFriend || liveFriendUids.includes(p.uid ?? p.id)) &&
                  !effectiveBlockedIds.includes(p.uid ?? p.id),
              )}
              onInviteFriendsToRoom={handleInviteFriendsToRoom}
            />
          )}

          {activeTab === 'inbox' && (
            <InboxView
              conversations={effectiveConversations}
              people={effectivePeople}
              profile={state.profile}
              activeConversationId={activeConversationId}
              blockedIds={effectiveBlockedIds}
              callsAllowedFrom={state.profile.privacy.callsAllowedFrom}
              selfUid={verifiedAuthUser?.uid}
              isLiveMode={Boolean(verifiedAuthUser)}
              loadingPeople={Boolean(verifiedAuthUser) && loadingRemoteUsers}
              loadingMessages={Boolean(
                verifiedAuthUser &&
                  activeLiveThreadId &&
                  !Object.prototype.hasOwnProperty.call(liveMessagesByThread, activeLiveThreadId),
              )}
              incomingRequests={liveSplitRequests.incomingPending}
              outgoingRequestUids={liveOutgoingUids}
              friendUids={liveFriendUids}
              onRefreshPeople={() => void loadRemoteDirectory()}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onRejectFriendRequest={handleRejectFriendRequest}
              onCancelFriendRequest={handleCancelFriendRequest}
              onSelectConversation={handleSelectConversation}
              onStartConversationWithPerson={handleMessagePerson}
              onSendMessage={handleSendChatMessage}
              onReactMessage={handleReactMessage}
              onEditMessage={handleEditMessage}
              onDeleteMessageForEveryone={handleDeleteMessageForEveryone}
              onDeleteMessageForMe={handleDeleteMessageForMe}
              onAcceptRequest={handleAcceptRequest}
              onIgnoreRequest={handleIgnoreRequest}
              onRequestDirectCall={handleRequestDirectCall}
              onInvitePersonToGame={handleInvitePersonToGameById}
              onOpenProfile={() => setProfileOpen(true)}
              onOpenSharedLink={({ postId, isReel, isStory }) => {
                setActiveConversationId(null);
                if (isStory) {
                  const hasStory = (verifiedAuthUser ? liveStatuses : state.socialStatuses ?? []).some(
                    (s) => s.authorUid === postId,
                  );
                  handleNavigate('home');
                  if (hasStory) {
                    setOpenStoryAuthorUid(postId);
                  } else {
                    showToast('This story is no longer available.', 'info');
                  }
                } else if (isReel) {
                  handleNavigate('reels');
                  setFocusReelTarget({ reelId: postId });
                } else {
                  const matched = effectiveSocialPosts.find((p) => p.id === postId);
                  if (matched && isVideoPostMedia(matched.imageUrl, matched.storagePath)) {
                    handleNavigate('reels');
                    setFocusReelTarget({ reelId: postId });
                  } else {
                    handleNavigate('home');
                    if (matched) {
                      setFocusPostTarget({ postId });
                    } else {
                      showToast('This post is no longer available.', 'info');
                    }
                  }
                }
              }}
              onRepostPost={handleRepostPost}
              onRepostStatusToStory={handleRepostStatusToStory}
              onBlockPersonById={handleBlockPerson}
              onReportPersonById={(id, name) =>
                setReportTarget({ type: 'person', id, name })
              }
              socialPosts={effectiveSocialPosts}
              socialStatuses={verifiedAuthUser ? liveStatuses : state.socialStatuses ?? []}
            />
          )}
        </main>
      </div>

      {/* Floating Instagram-style icon-only 5-tab mobile bottom navigation (hidden inside full-screen chat) */}
      <nav
        aria-label="Bottom navigation"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(0.7rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] lg:hidden ${
          activeTab === 'inbox' && activeConversationId ? 'hidden' : ''
        }`}
      >
        <div
          className={`pointer-events-auto grid h-[58px] w-full max-w-[420px] grid-cols-5 items-center gap-1 rounded-full border p-1.5 backdrop-blur-xl shadow-[0_8px_28px_rgba(24,18,46,0.16)] ${
            activeTab === 'reels'
              ? 'border-white/15 bg-[#12101B]/88'
              : 'border-[#E7E3F3] bg-white/95'
          }`}
        >
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                aria-label={label}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full w-full items-center justify-center rounded-full transition-colors cursor-pointer ${
                  activeTab === 'reels'
                    ? active
                      ? 'bg-white/16 text-white'
                      : 'text-white/70 hover:text-white'
                    : active
                      ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                      : 'text-[#524E5E] hover:bg-[#F8F7FC]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className="h-[23px] w-[23px]"
                    strokeWidth={active ? 2.4 : 1.9}
                    aria-hidden="true"
                  />
                  {id === 'inbox' && unreadTotal > 0 && (
                    <span className="unread-badge-pulse absolute -right-2.5 -top-1.5 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-bold leading-none text-white tabular-nums shadow-xs">
                      {unreadTotal}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Room preview modal when opened from Home */}
      {activeTab === 'home' && previewRoom && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-room-preview-title"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xl space-y-4">
            <h2 id="home-room-preview-title" className="font-display text-xl font-semibold text-[#201C2B]">
              {previewRoom.title}
            </h2>
            <p className="text-sm text-[#716D7D] tabular-nums">
              {previewRoom.category} · {previewRoom.language} · {previewRoom.participantsCount} inside
            </p>
            <p className="text-[15px] leading-relaxed text-[#524E5E]">
              {previewRoom.description}
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPreviewRoom(null)}
                className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] px-4 text-sm font-semibold text-[#201C2B]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = previewRoom.id;
                  setPreviewRoom(null);
                  handleJoinRoom(id);
                }}
                className="min-h-[44px] rounded-[14px] bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB]"
              >
                Join muted
              </button>
            </div>
          </div>
        </div>
      )}

      {profileOpen && (
        <ProfileSafetyDrawer
          profile={state.profile}
          authUser={verifiedAuthUser}
          authReady={authReady}
          authBusy={authBusy}
          people={effectivePeople}
          blockedIds={effectiveBlockedIds}
          blockedRecords={blockedRecords}
          friendsCount={
            verifiedAuthUser
              ? liveFriendUids.length
              : state.people.filter((p) => p.isFriend).length
          }
          incomingRequestsCount={liveSplitRequests.incomingPending.length}
          reports={effectiveReports}
          onClose={() => setProfileOpen(false)}
          onOpenExplore={() => {
            setProfileOpen(false);
            handleNavigate('explore');
          }}
          isStaffAccount={isStaffAccount}
          onOpenAdmin={() => {
            setProfileOpen(false);
            setAdminMode(true);
          }}
          onGoogleSignIn={handleGoogleSignIn}
          onOpenAuthPage={() => handleOpenAuthPage('login')}
          onSignOut={handleSignOut}
          onUpdateProfile={handleUpdateProfile}
          onUnblockPerson={handleUnblockPerson}
          onResetApp={handleResetApp}
        />
      )}

      {reportTarget && (
        <SafetyReportModal
          targetType={reportTarget.type}
          targetName={reportTarget.name}
          onClose={() => setReportTarget(null)}
          onSubmit={handleSubmitReport}
          onBlockAlso={
            reportTarget.type === 'person' && reportTarget.id
              ? () => handleBlockPerson(reportTarget.id!, reportTarget.name)
              : undefined
          }
        />
      )}

      {pendingPermission && (
        <CallPermissionModal
          mode={pendingPermission.mode}
          targetName={pendingPermission.title}
          isGroup={pendingPermission.kind === 'group'}
          onCancel={() => {
            if (pendingPermission.callId && pendingPermission.offerSdp && verifiedAuthUser) {
              void declineDirectCall(pendingPermission.callId, verifiedAuthUser.uid);
            }
            setPendingPermission(null);
          }}
          onAllow={handleConfirmPermission}
        />
      )}

      {callSession.activeCall?.kind === 'direct' && (
        <CallStageModal
          session={callSession.activeCall}
          peerName={
            callSession.activeCall.peerName ||
            activeDirectConversation?.personName ||
            callSession.activeCall.title
          }
          peerInitials={
            callSession.activeCall.peerInitials ||
            activeDirectConversation?.personInitials ||
            callSession.activeCall.title.slice(0, 2).toUpperCase()
          }
          peerColor={
            callSession.activeCall.peerColor ||
            activeDirectConversation?.avatarColor ||
            '#6C4CF1'
          }
          peerPhotoURL={callSession.activeCall.peerPhotoURL}
          participants={callSession.participants}
          selfId={callSession.selfId}
          audioEnabled={callSession.audioEnabled}
          videoEnabled={callSession.videoEnabled}
          speakerOn={callSession.speakerOn}
          cameraFacing={callSession.cameraFacing}
          switchingCamera={callSession.switchingCamera}
          ringtoneBlocked={callSession.ringtoneBlocked}
          elapsedSeconds={callSession.elapsedSeconds}
          mediaNotice={callSession.mediaNotice}
          canRetryConnection={callSession.canRetryConnection}
          localStream={callSession.localStream}
          remoteStreams={callSession.remoteStreams}
          remoteRelayVideoFrames={callSession.remoteRelayVideoFrames}
          relayAudioBlocked={callSession.relayAudioBlocked}
          onUnlockAudio={callSession.unlockAudioOutput}
          onUnlockRingtone={callSession.unlockRingtoneAudio}
          onRetryConnection={() => void callSession.retryCallConnection()}
          onToggleAudio={() => void callSession.toggleAudio()}
          onToggleVideo={() => void callSession.toggleVideo()}
          onSwitchCamera={() => void callSession.switchCamera()}
          onToggleSpeaker={callSession.toggleSpeaker}
          onEndCall={() => callSession.endCall()}
          onReportAndEnd={() => {
            const name =
              callSession.activeCall?.peerName ||
              activeDirectConversation?.personName ||
              callSession.activeCall?.title ||
              'User';
            const id =
              callSession.activeCall?.peerUid || activeDirectConversation?.personId;
            callSession.endCall(true);
            setReportTarget({ type: 'person', id, name });
          }}
          onCopyInvite={handleCopyInvite}
          disableHistoryBackGuard
          minimizeSignal={callMinimizeSignal}
          onExpandedChange={setCallExpanded}
        />
      )}

      {callSession.incomingCall && !pendingPermission && !callSession.activeCall && (
        <IncomingCallBanner
          incoming={callSession.incomingCall}
          ringtoneBlocked={callSession.ringtoneBlocked}
          onUnlockRingtone={callSession.unlockRingtoneAudio}
          onAccept={handleAcceptIncomingCall}
          onDecline={callSession.declineIncomingCall}
        />
      )}

      {incomingGameInvite &&
        !pendingPermission &&
        !callSession.activeCall &&
        !callSession.incomingCall &&
        !activeGame && (
          <IncomingGameBanner
            session={incomingGameInvite}
            onAccept={handleAcceptGameInvite}
            onDecline={handleDeclineGameInvite}
          />
        )}

      <NotificationsModal
        open={notificationsOpen}
        notifications={liveNotifications}
        incomingRequestByFromUid={Object.fromEntries(
          liveSplitRequests.incomingPending.map((r) => [r.fromUid, r.id]),
        )}
        onClose={() => setNotificationsOpen(false)}
        onOpenNotification={(notif) => {
          setNotificationsOpen(false);
          if (verifiedAuthUser && !notif.read) {
            setLiveNotifications((prev) =>
              prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)),
            );
            void markNotificationRead(verifiedAuthUser.uid, notif.id).catch(() => {});
          }
          if (notif.type === 'story_mention') {
            const targetAuthorUid = notif.targetId || notif.actorUid;
            const hasStory = (verifiedAuthUser ? liveStatuses : state.socialStatuses ?? []).some(
              (s) => s.authorUid === targetAuthorUid,
            );
            handleNavigate('home');
            if (hasStory) {
              setOpenStoryAuthorUid(targetAuthorUid);
            } else {
              showToast('This story is no longer available.', 'info');
            }
          } else if (
            notif.type === 'post_like' ||
            notif.type === 'post_comment' ||
            notif.type === 'post_mention' ||
            notif.type === 'friend_post'
          ) {
            const targetPostId = notif.targetId;
            const matchedPost = targetPostId
              ? effectiveSocialPosts.find((p) => p.id === targetPostId)
              : undefined;
            if (!matchedPost) {
              handleNavigate('home');
              showToast('This post is no longer available.', 'info');
              return;
            }
            const isReelTarget = isVideoPostMedia(matchedPost.imageUrl, matchedPost.storagePath);
            if (isReelTarget) {
              handleNavigate('reels');
              setFocusReelTarget({
                reelId: matchedPost.id,
                openComments: notif.type === 'post_comment',
              });
            } else {
              handleNavigate('home');
              setFocusPostTarget({
                postId: matchedPost.id,
                openComments: notif.type === 'post_comment',
                openLikes: notif.type === 'post_like',
              });
            }
          } else if (notif.type === 'friend_accept') {
            const match = effectivePeople.find((p) => (p.uid ?? p.id) === notif.actorUid);
            if (match) {
              handleMessagePerson(match);
            } else {
              handleNavigate('home');
            }
          } else if (notif.type === 'friend_request') {
            handleNavigate('home');
            setFocusFriendRequests(true);
          } else if (notif.type === 'room_invite') {
            const targetRoom = effectiveRooms.find((r) => r.id === notif.targetId);
            handleNavigate('rooms');
            if (targetRoom) {
              setActiveRoomId(targetRoom.id);
            } else {
              showToast('This room is no longer available.', 'info');
            }
          } else {
            handleNavigate('home');
          }
        }}
        onMarkAllRead={() => {
          if (!verifiedAuthUser) return;
          const unreadIds = liveNotifications.filter((n) => !n.read).map((n) => n.id);
          if (unreadIds.length === 0) return;
          setLiveNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          void markAllNotificationsRead(verifiedAuthUser.uid, unreadIds).catch(() => {});
        }}
        onDeleteNotification={(notificationId) => {
          if (!verifiedAuthUser) return;
          setLiveNotifications((prev) => prev.filter((n) => n.id !== notificationId));
          void deleteUserNotification(verifiedAuthUser.uid, notificationId).catch(() => {});
        }}
        onAcceptFriendRequest={(requestId, notif) => {
          const req = liveSplitRequests.incomingPending.find((r) => r.id === requestId);
          if (req) handleAcceptFriendRequest(req);
          if (verifiedAuthUser && !notif.read) {
            setLiveNotifications((prev) =>
              prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)),
            );
            void markNotificationRead(verifiedAuthUser.uid, notif.id).catch(() => {});
          }
        }}
        onRejectFriendRequest={(requestId, notif) => {
          handleRejectFriendRequest(requestId);
          if (verifiedAuthUser) {
            setLiveNotifications((prev) => prev.filter((n) => n.id !== notif.id));
            void deleteUserNotification(verifiedAuthUser.uid, notif.id).catch(() => {});
          }
        }}
      />

      <OfflineIndicator />
      <ToastStack toasts={toasts} inCall={Boolean(callSession.activeCall)} />
      <ConfettiOverlay burst={confettiBurst} onComplete={handleConfettiComplete} />
    </div>
  );
}

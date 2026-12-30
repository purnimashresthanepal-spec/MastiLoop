import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  ExternalLink,
  Flame,
  Gamepad2,
  Image as ImageIcon,
  Languages,
  Loader2,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
  Plus,
  PlusCircle,
  RefreshCw,
  Repeat2,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import type { CallMode } from '../hooks/useCallSession';
import type {
  Conversation,
  FriendRequestItem,
  GameId,
  ImageStatus,
  Person,
  PrivacyLevel,
  SocialPost,
  UserProfile,
} from '../types';
import {
  formatRelativeMinutes,
  getLoopTranslateText,
  getStreakSnapshot,
} from '../utils/appLogic';
import { canStartDirectCall } from '../utils/callLogic';
import { pickCuteAnimalBuddy } from '../utils/animalBuddies';
import { AnimatedAnimalBuddy } from './social/AnimatedAnimalBuddy';
import {
  MESSAGE_REACTIONS,
  MESSENGER_QUICK_REACTIONS,
  encodeQuotedReplyMessage,
  formatCallLogDurationLabel,
  formatCallLogTitle,
  parseCallLogMessage,
  parseQuotedReplyMessage,
} from '../utils/chatLogic';
import {
  TEXT_POST_BACKGROUNDS,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  getTextPostBackgroundId,
  isTextOnlyPost,
  isVideoPostMedia,
  parseSharedPostLinkFromText,
  resolveActiveMentionedStory,
} from '../utils/socialFeedLogic';
import { stripCaptionMetadataTags } from '../utils/notificationLogic';
import {
  getFriendRequestId,
  getRelationshipStatus,
  searchPeopleDirectory,
  sortPeopleForDirectory,
} from '../utils/discoveryLogic';
import {
  compressImageFileToBlob,
  uploadChatVideoToStorage,
  uploadCompressedImageToStorage,
  uploadVoiceNoteToStorage,
  type ProcessedImageResult,
} from '../services/storageMediaService';
import { isVideoFileCandidate } from '../utils/mediaUploadLogic';
import { appendCustomMusicTagToCaption } from '../utils/photoEditorLogic';
import { Avatar } from './Avatar';
import { VoiceNotePlayer } from './chat/VoiceNotePlayer';
import { PhotoEditorModal } from './PhotoEditorModal';
import { FriendProfileModal } from './social/FriendProfileModal';
import {
  RealtimeCameraModal,
  type CameraCaptureMode,
  type RealtimeCameraCaptureResult,
} from './media/RealtimeCameraModal';

interface InboxViewProps {
  conversations: Conversation[];
  people: Person[];
  profile: UserProfile;
  activeConversationId: string | null;
  blockedIds: string[];
  callsAllowedFrom: PrivacyLevel;
  selfUid?: string;
  isLiveMode?: boolean;
  loadingPeople?: boolean;
  loadingMessages?: boolean;
  incomingRequests?: FriendRequestItem[];
  outgoingRequestUids?: string[];
  friendUids?: string[];
  onRefreshPeople?: () => void;
  onSendFriendRequest?: (personId: string) => void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => void;
  onRejectFriendRequest?: (requestId: string) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onSelectConversation: (id: string | null) => void;
  onStartConversationWithPerson: (person: Person) => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    isVoiceNote?: boolean,
    voiceDuration?: string,
    media?: { type: 'image' | 'video'; url: string },
  ) => void;
  onReactMessage: (conversationId: string, messageId: string, emoji: string) => void;
  onEditMessage?: (conversationId: string, messageId: string, nextText: string) => void;
  onDeleteMessageForEveryone?: (
    conversationId: string,
    messageId: string,
    mediaUrl?: string,
  ) => void;
  onDeleteMessageForMe?: (conversationId: string, messageId: string) => void;
  onAcceptRequest: (conversationId: string) => void;
  onIgnoreRequest: (conversationId: string) => void;
  onRequestDirectCall: (conversation: Conversation, mode: CallMode) => void;
  onInvitePersonToGame?: (personId: string, personName: string, gameId: GameId) => void;
  onBlockPersonById: (personId: string, personName: string) => void;
  onReportPersonById: (personId: string, personName: string) => void;
  onOpenProfile?: () => void;
  onOpenSharedLink?: (target: { postId: string; isReel: boolean; isStory?: boolean }) => void;
  onRepostPost?: (post: SocialPost) => Promise<void> | void;
  onRepostStatusToStory?: (status: ImageStatus) => Promise<void> | void;
  socialPosts?: SocialPost[];
  socialStatuses?: ImageStatus[];
}

export const InboxView: React.FC<InboxViewProps> = ({
  conversations,
  people,
  profile,
  activeConversationId,
  blockedIds,
  callsAllowedFrom,
  selfUid,
  isLiveMode = false,
  loadingPeople = false,
  loadingMessages = false,
  incomingRequests = [],
  outgoingRequestUids = [],
  friendUids = [],
  onRefreshPeople,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRejectFriendRequest,
  onCancelFriendRequest,
  onSelectConversation,
  onStartConversationWithPerson,
  onSendMessage,
  onReactMessage,
  onEditMessage,
  onDeleteMessageForEveryone,
  onDeleteMessageForMe,
  onAcceptRequest,
  onIgnoreRequest,
  onRequestDirectCall,
  onInvitePersonToGame,
  onBlockPersonById,
  onReportPersonById,
  onOpenProfile,
  onOpenSharedLink,
  onRepostPost,
  onRepostStatusToStory,
  socialPosts = [],
  socialStatuses = [],
}) => {
  const [chatRepostBusyId, setChatRepostBusyId] = useState<string | null>(null);
  const streak = useMemo(() => getStreakSnapshot(profile.streak), [profile.streak]);
  const animalBuddy = useMemo(
    () => pickCuteAnimalBuddy(profile.username || profile.displayName || profile.country),
    [profile.country, profile.displayName, profile.username],
  );
  const [filterTab, setFilterTab] = useState<'chats' | 'requests'>('chats');
  const [draft, setDraft] = useState('');
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatQuery, setNewChatQuery] = useState('');
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [showGameMenu, setShowGameMenu] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showCameraMenu, setShowCameraMenu] = useState(false);
  const [cameraModalMode, setCameraModalMode] = useState<CameraCaptureMode | null>(null);
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [profileTargetConv, setProfileTargetConv] = useState<Conversation | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState<'image' | 'video' | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [chatPhotoEditor, setChatPhotoEditor] = useState<{
    conversationId: string;
    image: ProcessedImageResult;
  } | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [actionSheetMsgId, setActionSheetMsgId] = useState<string | null>(null);
  const [showAllReactionsInSheet, setShowAllReactionsInSheet] = useState(false);
  const [showMoreInSheet, setShowMoreInSheet] = useState(false);
  const [replyingToMsg, setReplyingToMsg] = useState<{
    id: string;
    senderName: string;
    snippet: string;
  } | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [editingMsg, setEditingMsg] = useState<{ id: string; originalText: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    sender: 'self' | 'other';
    isVoiceNote: boolean;
    mediaType?: 'image' | 'video';
    isDeletedForEveryone?: boolean;
    mediaUrl?: string;
  } | null>(null);
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'uploading'>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingSecondsRef = useRef(0);
  const shouldSendOnStopRef = useRef(false);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const stopRecordingTimer = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const releaseMicStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const formatRecDuration = (secs: number) => {
    const safe = Math.max(1, Math.floor(secs));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const cancelVoiceRecording = () => {
    shouldSendOnStopRef.current = false;
    stopRecordingTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    releaseMicStream();
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    setRecordingState('idle');
  };

  useEffect(() => {
    return () => {
      shouldSendOnStopRef.current = false;
      stopRecordingTimer();
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore unmount stop errors
        }
      }
      releaseMicStream();
    };
  }, []);

  useEffect(() => {
    if (recordingState === 'recording') {
      cancelVoiceRecording();
    }
    setVoiceError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId]);

  const startVoiceRecording = async () => {
    if (!activeConversation || recordingState !== 'idle') return;
    setVoiceError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('Voice recording is not supported on this browser.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      setVoiceError(
        msg.includes('denied') || msg.includes('permission')
          ? 'Microphone permission was denied. Allow mic access in browser settings.'
          : 'Could not access your microphone. Please check your device settings.',
      );
      return;
    }

    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    const chosenMime = candidates.find(
      (type) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type),
    );

    let recorder: MediaRecorder;
    try {
      recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 48000 })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        setVoiceError('Could not start voice recording on this device.');
        return;
      }
    }

    const conversationId = activeConversation.id;
    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;
    audioChunksRef.current = [];
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
    shouldSendOnStopRef.current = false;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      stopRecordingTimer();
      releaseMicStream();
      const shouldSend = shouldSendOnStopRef.current;
      shouldSendOnStopRef.current = false;
      const elapsed = Math.max(1, recordingSecondsRef.current);
      const chunks = audioChunksRef.current;
      audioChunksRef.current = [];
      mediaRecorderRef.current = null;
      setRecordingSeconds(0);
      recordingSecondsRef.current = 0;

      if (!shouldSend || chunks.length === 0) {
        setRecordingState('idle');
        return;
      }

      const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
      const audioBlob = new Blob(chunks, { type: finalMime });
      if (audioBlob.size < 120) {
        setVoiceError('Recording was too short. Hold and speak for at least 1 second.');
        setRecordingState('idle');
        return;
      }

      const durationLabel = formatRecDuration(elapsed);

      if (!isLiveMode) {
        const localUrl = URL.createObjectURL(audioBlob);
        onSendMessage(conversationId, localUrl, true, durationLabel);
        setRecordingState('idle');
        return;
      }

      setRecordingState('uploading');
      void uploadVoiceNoteToStorage({ blob: audioBlob })
        .then(({ downloadUrl }) => {
          onSendMessage(conversationId, downloadUrl, true, durationLabel);
        })
        .catch((uploadErr) => {
          setVoiceError(
            uploadErr instanceof Error
              ? uploadErr.message
              : 'Could not upload voice note. Please try again.',
          );
        })
        .finally(() => {
          setRecordingState('idle');
        });
    };

    recorder.onerror = () => {
      cancelVoiceRecording();
      setVoiceError('Voice recording interrupted. Please try again.');
    };

    recorder.start(250);
    setRecordingState('recording');
    recordingTimerRef.current = window.setInterval(() => {
      recordingSecondsRef.current += 1;
      setRecordingSeconds(recordingSecondsRef.current);
      if (recordingSecondsRef.current >= 90) {
        shouldSendOnStopRef.current = true;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      }
    }, 1000);
  };

  const stopAndSendVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') {
      cancelVoiceRecording();
      return;
    }
    shouldSendOnStopRef.current = true;
    stopRecordingTimer();
    rec.stop();
  };

  const blockedSet = new Set(blockedIds);
  const visibleAll = conversations.filter((c) => !blockedSet.has(c.personId));
  const chats = visibleAll.filter((c) => !c.isRequest);
  const requests = visibleAll.filter((c) => c.isRequest);
  const rawList = filterTab === 'chats' ? chats : requests;
  const list = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return rawList;
    return rawList.filter((conv) => {
      const name = (conv.personName ?? '').toLowerCase();
      const region = (conv.regionLabel ?? '').toLowerCase();
      const language = (conv.language ?? '').toLowerCase();
      const preview = (conv.lastMessagePreview ?? '').toLowerCase();
      const lastText = (conv.messages[conv.messages.length - 1]?.text ?? '').toLowerCase();
      return (
        name.includes(q) ||
        region.includes(q) ||
        language.includes(q) ||
        preview.includes(q) ||
        lastText.includes(q)
      );
    });
  }, [rawList, chatSearchQuery]);

  const activeConversation = activeConversationId
    ? visibleAll.find((c) => c.id === activeConversationId) ?? null
    : null;

  const activePerson = useMemo(
    () =>
      activeConversation
        ? people.find((p) => p.id === activeConversation.personId) ?? null
        : null,
    [activeConversation, people],
  );

  const incomingFromSet = useMemo(
    () => new Set(incomingRequests.map((r) => r.fromUid)),
    [incomingRequests],
  );
  const outgoingToSet = useMemo(() => new Set(outgoingRequestUids), [outgoingRequestUids]);
  const friendSet = useMemo(() => new Set(friendUids), [friendUids]);

  const availablePeopleForNewChat = useMemo(() => {
    const blocked = new Set(blockedIds);
    const existingByPerson = new Map(visibleAll.map((c) => [c.personId, c]));
    const visiblePeople = people.filter((p) => {
      const uid = p.uid ?? p.id;
      if (selfUid && uid === selfUid) return false;
      return !blocked.has(uid);
    });
    const searched = searchPeopleDirectory(visiblePeople, newChatQuery);
    const sorted = sortPeopleForDirectory(
      searched,
      incomingFromSet,
      outgoingToSet,
      friendSet,
    );
    return sorted.map((person) => ({
      person,
      existingConversation:
        existingByPerson.get(person.id) ??
        (person.uid ? existingByPerson.get(person.uid) : undefined) ??
        null,
    }));
  }, [
    people,
    visibleAll,
    blockedIds,
    selfUid,
    newChatQuery,
    incomingFromSet,
    outgoingToSet,
    friendSet,
  ]);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const openMessageActionSheet = (messageId: string) => {
    clearLongPressTimer();
    setReactionPickerMsgId(null);
    setShowAllReactionsInSheet(false);
    setShowMoreInSheet(false);
    setActionSheetMsgId(messageId);
  };

  const closeMessageActionSheet = () => {
    setActionSheetMsgId(null);
    setShowAllReactionsInSheet(false);
    setShowMoreInSheet(false);
  };

  useEffect(() => {
    setDraft('');
    setReactionPickerMsgId(null);
    closeMessageActionSheet();
    setReplyingToMsg(null);
    setEditingMsg(null);
    setDeleteTarget(null);
    setShowHeaderMenu(false);
    setShowCameraMenu(false);
    setShowGameMenu(false);
    setMediaError(null);
    setLightboxImageUrl(null);
  }, [activeConversationId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (lightboxImageUrl) {
          setLightboxImageUrl(null);
        } else if (deleteTarget) {
          setDeleteTarget(null);
        } else if (actionSheetMsgId) {
          closeMessageActionSheet();
        } else if (reactionPickerMsgId) {
          setReactionPickerMsgId(null);
        } else if (showCameraMenu) {
          setShowCameraMenu(false);
        } else if (showEmojiTray) {
          setShowEmojiTray(false);
        } else if (showHeaderMenu) {
          setShowHeaderMenu(false);
        } else if (editingMsg) {
          setEditingMsg(null);
          setDraft('');
        } else if (replyingToMsg) {
          setReplyingToMsg(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    lightboxImageUrl,
    deleteTarget,
    actionSheetMsgId,
    reactionPickerMsgId,
    showCameraMenu,
    showEmojiTray,
    showHeaderMenu,
    editingMsg,
    replyingToMsg,
  ]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const messageCount = activeConversation?.messages.length ?? 0;
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeConversationId, messageCount]);

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!activeConversation || !trimmed) return;
    if (editingMsg) {
      if (trimmed !== editingMsg.originalText) {
        onEditMessage?.(activeConversation.id, editingMsg.id, trimmed);
      }
      setEditingMsg(null);
      setDraft('');
      return;
    }
    const outgoingText = replyingToMsg
      ? encodeQuotedReplyMessage(replyingToMsg.senderName, replyingToMsg.snippet, trimmed)
      : trimmed;
    onSendMessage(activeConversation.id, outgoingText);
    setReplyingToMsg(null);
    setDraft('');
  };

  const processChatMediaFile = async (
    file: File,
    forcedType?: 'image' | 'video',
  ) => {
    if (!activeConversation) return;
    const conversationId = activeConversation.id;
    const isVideo = forcedType === 'video' || isVideoFileCandidate(file);

    setMediaError(null);
    setShowCameraMenu(false);

    try {
      if (isVideo) {
        if (file.size > 50 * 1024 * 1024) {
          setMediaError('Video is too large (max 50 MB). Please choose or record a shorter clip.');
          return;
        }
        setUploadingMedia('video');
        if (!isLiveMode) {
          const previewUrl = URL.createObjectURL(file);
          onSendMessage(conversationId, 'Video', false, undefined, {
            type: 'video',
            url: previewUrl,
          });
          return;
        }
        const { downloadUrl } = await uploadChatVideoToStorage({ file });
        onSendMessage(conversationId, 'Video', false, undefined, {
          type: 'video',
          url: downloadUrl,
        });
      } else {
        setUploadingMedia('image');
        const processed = await compressImageFileToBlob(file, 1280);
        setChatPhotoEditor({ conversationId, image: processed });
      }
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? err.message
          : 'Could not send this media file. Please try again.',
      );
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleMediaFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
    forcedType?: 'image' | 'video',
  ) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []).slice(0, 10);
    input.value = '';
    if (files.length === 0 || !activeConversation) {
      return;
    }
    for (const file of files) {
      await processChatMediaFile(file, forcedType);
    }
  };

  const handleChatCameraCapture = (result: RealtimeCameraCaptureResult) => {
    void processChatMediaFile(result.file, result.kind);
  };

  const handleStartEdit = (messageId: string, currentText: string) => {
    setReactionPickerMsgId(null);
    setEditingMsg({ id: messageId, originalText: currentText });
    setDraft(currentText);
    window.setTimeout(() => {
      replyInputRef.current?.focus();
    }, 0);
  };

  const handleCancelEdit = () => {
    setEditingMsg(null);
    setDraft('');
  };

  const toggleTranslate = (messageId: string) => {
    setTranslatedIds((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  };

  return (
    <div className="space-y-2.5 sm:space-y-3">
      <header
        className={`flex-wrap items-center justify-between gap-2 ${
          activeConversation ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display text-lg font-semibold tracking-tight text-[#201C2B] sm:text-xl">
              Inbox
            </h1>

            <button
              type="button"
              data-testid="inbox-streak-badge"
              onClick={onOpenProfile}
              aria-label={`Daily streak: ${streak.displayCount} ${streak.displayCount === 1 ? 'day' : 'days'}.`}
              className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-left transition-colors whitespace-nowrap shrink-0 ${
                streak.activeToday
                  ? 'border-[#FFC857] bg-[#FFF6DC] text-[#201C2B] hover:bg-[#FFEDC2]'
                  : 'border-[#F5D67B] bg-[#FFF9E8] text-[#201C2B] hover:bg-[#FFF2CC]'
              }`}
            >
              <span
                className={`inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${
                  streak.activeToday ? 'bg-[#FFC857] text-[#201C2B]' : 'bg-[#FFEDC2] text-[#B45309]'
                }`}
              >
                <Flame className="h-2.5 w-2.5" aria-hidden="true" />
              </span>
              <span className="font-display text-[11px] font-semibold leading-none text-[#201C2B] tabular-nums">
                {streak.displayCount}d streak
              </span>
              {streak.activeToday && (
                <Check className="h-3 w-3 shrink-0 text-[#175B40]" aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={`Open profile for ${profile.displayName} (${animalBuddy.label})`}
            title={animalBuddy.label}
            data-testid="inbox-animal-buddy"
            className="group inline-flex min-h-[30px] items-center gap-1.5 text-left transition-colors shrink-0 sm:rounded-full sm:border sm:border-[#E7E3F3] sm:bg-white sm:px-2 sm:py-0.5 sm:hover:bg-[#F3F0FF]"
          >
            <span aria-hidden="true" className="inline-flex h-[32px] w-[58px] shrink-0 items-center justify-center sm:h-[34px] sm:w-[62px]">
              <AnimatedAnimalBuddy id={animalBuddy.id} label={animalBuddy.label} className="h-[32px] w-[58px] sm:h-[34px] sm:w-[62px]" />
            </span>
            <span className="hidden sm:block text-xs font-semibold text-[#201C2B] leading-tight pr-0.5">
              {profile.displayName}
            </span>
          </button>
        </div>

        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          <div className="flex flex-1 sm:flex-none min-w-0 items-center rounded-xl bg-[#F3F0FF] p-0.5">
            <button
              type="button"
              onClick={() => {
                setFilterTab('chats');
                onSelectConversation(null);
              }}
              aria-pressed={filterTab === 'chats'}
              className={`inline-flex flex-1 sm:flex-none min-h-[32px] sm:min-h-[34px] items-center justify-center rounded-[10px] px-2.5 sm:px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filterTab === 'chats' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              Chats ({chats.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('requests');
                onSelectConversation(null);
              }}
              aria-pressed={filterTab === 'requests'}
              className={`inline-flex flex-1 sm:flex-none min-h-[32px] sm:min-h-[34px] items-center justify-center gap-1 rounded-[10px] px-2.5 sm:px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filterTab === 'requests' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              <span>Requests</span>
              {requests.length > 0 ? (
                <span className="relative unread-badge-pulse inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B70] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {requests.length}
                </span>
              ) : (
                <span>(0)</span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setNewChatQuery('');
              setNewChatOpen(true);
              if (isLiveMode && onRefreshPeople) {
                onRefreshPeople();
              }
            }}
            className="inline-flex min-h-[34px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#6C4CF1] px-2.5 sm:px-3 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            New chat
          </button>
        </div>
      </header>

      {incomingRequests.length > 0 && (
        <section
          aria-label="Friend requests"
          className={`space-y-1.5 ${
            activeConversation ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm font-semibold text-[#201C2B]">
              Friend requests ({incomingRequests.length})
            </h2>
            <span className="text-[11px] font-medium text-[#6C4CF1]">
              Accept to unlock calls
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-[#F3F0FF]/65 px-2.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    initials={req.fromInitials}
                    color={req.fromAvatarColor}
                    photoUrl={req.fromPhotoURL}
                    size="sm"
                    shape="circle"
                    alt={req.fromName}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#201C2B]">
                      {req.fromName}
                    </p>
                    <p className="truncate text-[11.5px] text-[#716D7D]">
                      @{req.fromUsername} · {req.fromRegion}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAcceptFriendRequest?.(req)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#2BAE7B] px-3 text-[11.5px] font-semibold text-white hover:bg-[#239367]"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectFriendRequest?.(req.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#F1EEF8] px-3 text-[11.5px] font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-5">
        {/* List pane — clean borderless Messenger-style */}
        <section
          className={`lg:col-span-5 ${
            activeConversation ? 'hidden lg:block' : 'block'
          }`}
        >
          {(rawList.length > 0 || chatSearchQuery.trim().length > 0) && (
            <div className="pb-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#716D7D]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Search chats or friends…"
                  aria-label="Search chats or friends"
                  data-testid="inbox-chat-search-input"
                  className="min-h-[36px] w-full rounded-full bg-[#F1EEF8] pl-9 pr-8 text-[13px] text-[#201C2B] placeholder:text-[#716D7D] focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/40"
                />
                {chatSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setChatSearchQuery('')}
                    aria-label="Clear chat search"
                    className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#716D7D] hover:bg-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          {list.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="font-display text-[15px] font-semibold text-[#201C2B]">
                {chatSearchQuery.trim()
                  ? `No ${filterTab === 'chats' ? 'chats' : 'requests'} matched “${chatSearchQuery.trim()}”.`
                  : filterTab === 'chats'
                    ? 'No conversations yet.'
                    : 'All caught up on requests.'}
              </p>
              <p className="text-[13px] text-[#716D7D]">
                {chatSearchQuery.trim()
                  ? 'Try another name or clear your search.'
                  : filterTab === 'chats'
                    ? 'Find a game or say hello to a friend.'
                    : 'New messages from people you haven’t connected with will appear here.'}
              </p>
              {chatSearchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setChatSearchQuery('')}
                  className="mt-1 inline-flex min-h-[34px] items-center justify-center rounded-full bg-[#F3F0FF] px-4 text-xs font-semibold text-[#6C4CF1] hover:bg-[#E7E0FF]"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              {list.map((conv) => {
                const lastMessage = conv.messages[conv.messages.length - 1];
                const isSelected = activeConversation?.id === conv.id;
                const hasUnread = conv.unreadCount > 0;
                const previewText =
                  conv.isRequest && conv.requestNote
                    ? conv.requestNote
                    : conv.lastMessagePreview || lastMessage?.text || 'Start a conversation';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`flex w-full items-center gap-2.5 rounded-2xl px-1.5 py-2 text-left transition-colors ${
                      isSelected ? 'bg-[#F3F0FF]' : 'hover:bg-[#F3F0FF]/50 active:bg-[#F3F0FF]/80'
                    }`}
                  >
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`View ${conv.personName}'s profile`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setProfileTargetConv(conv);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          setProfileTargetConv(conv);
                        }
                      }}
                      className="shrink-0 rounded-full transition-transform hover:scale-105"
                    >
                      <Avatar
                        initials={conv.personInitials}
                        color={conv.avatarColor}
                        photoUrl={conv.personPhotoURL}
                        size="md"
                        shape="circle"
                        alt={conv.personName}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`truncate text-[14px] leading-tight text-[#201C2B] ${
                            hasUnread ? 'font-bold' : 'font-semibold'
                          }`}
                        >
                          {conv.personName}
                        </span>
                        <span
                          className={`text-[11px] whitespace-nowrap shrink-0 tabular-nums ${
                            hasUnread ? 'font-semibold text-[#6C4CF1]' : 'text-[#716D7D]'
                          }`}
                        >
                          {formatRelativeMinutes(conv.lastActivityMinutes)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`min-w-0 flex-1 truncate text-[12.5px] leading-snug ${
                            hasUnread ? 'font-semibold text-[#201C2B]' : 'text-[#716D7D]'
                          }`}
                        >
                          {previewText}
                        </p>
                        {hasUnread && (
                          <span
                            className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#6C4CF1] px-1 text-[10px] font-bold leading-none text-white tabular-nums"
                            aria-label={`${conv.unreadCount} unread`}
                          >
                            {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Thread pane */}
        <section
          className={`lg:col-span-7 overflow-hidden flex-col min-w-0 ${
            activeConversation
              ? 'chat-doodle-bg fixed inset-0 z-40 h-[100dvh] rounded-none border-0 flex lg:static lg:z-auto lg:h-[640px] lg:rounded-[20px] lg:border lg:border-[#E7E3F3]'
              : 'bg-white min-h-[460px] lg:h-[640px] rounded-[20px] border border-[#E7E3F3] hidden lg:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2">
              <p className="font-display text-lg font-semibold text-[#201C2B]">
                Choose a conversation
              </p>
              <p className="max-w-xs text-sm text-[#716D7D]">
                You can translate messages with LoopTranslate, share photos, videos, or voice notes, and start friend-only calls.
              </p>
            </div>
          ) : (
            <>
              <div className="chat-header-bar flex shrink-0 items-center justify-between gap-1.5 border-b px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] lg:px-3.5 lg:py-2.5">
                <div className="flex items-center gap-1 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    aria-label="Back to conversations"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5 lg:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTargetConv(activeConversation)}
                    aria-label={`View ${activeConversation.personName}'s profile`}
                    data-testid="inbox-open-friend-profile"
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 pr-1.5 text-left transition-colors hover:bg-black/5"
                  >
                    <Avatar
                      initials={activeConversation.personInitials}
                      color={activeConversation.avatarColor}
                      photoUrl={activeConversation.personPhotoURL}
                      size="sm"
                      shape="circle"
                      alt={activeConversation.personName}
                      className="!h-9 !w-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-[15px] font-semibold leading-tight text-[#201C2B]">
                        {activeConversation.personName}
                      </h2>
                      <p className="truncate text-[11px] leading-tight text-[#716D7D]">
                        {activeConversation.regionLabel} · {activeConversation.language}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {!activeConversation.isRequest && (() => {
                    const eligibility = canStartDirectCall(
                      activeConversation,
                      callsAllowedFrom,
                      blockedSet.has(activeConversation.personId),
                    );
                    const isFriendForGame =
                      !blockedSet.has(activeConversation.personId) &&
                      friendUids.includes(activeConversation.personId);
                    return (
                      <>
                        {onInvitePersonToGame && isFriendForGame && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setShowGameMenu((prev) => !prev)}
                              aria-expanded={showGameMenu}
                              aria-label={`Play a game with ${activeConversation.personName}`}
                              data-testid="inbox-play-game-button"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5"
                            >
                              <Gamepad2 className="h-[19px] w-[19px]" aria-hidden="true" />
                            </button>
                            {showGameMenu && (
                              <div
                                role="menu"
                                className="game-pop-in absolute right-0 top-12 z-30 w-48 rounded-2xl border border-[#E7E3F3] bg-white p-1.5 shadow-xl"
                              >
                                <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#716D7D]">
                                  Play with {activeConversation.personName}
                                </p>
                                {(
                                  [
                                    { id: 'world-quiz', label: 'World Quiz' },
                                    { id: 'draw-guess', label: 'Draw & Guess' },
                                    { id: 'two-truths', label: 'Two Truths & a Lie' },
                                    { id: 'word-scramble', label: 'Word Scramble' },
                                    { id: 'emoji-decode', label: 'Emoji Decode' },
                                    { id: 'memory-match', label: 'Memory Match' },
                                    { id: 'would-you-rather', label: 'Would You Rather' },
                                    { id: 'imposter-game', label: 'Imposter Mystery' },
                                  ] as { id: GameId; label: string }[]
                                ).map((game) => (
                                  <button
                                    key={game.id}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setShowGameMenu(false);
                                      onInvitePersonToGame(
                                        activeConversation.personId,
                                        activeConversation.personName,
                                        game.id,
                                      );
                                    }}
                                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                                  >
                                    <Gamepad2 className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                                    {game.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={!eligibility.allowed}
                          title={eligibility.reason || `Video call ${activeConversation.personName}`}
                          onClick={() => onRequestDirectCall(activeConversation, 'video')}
                          aria-label={`Video call ${activeConversation.personName}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Video className="h-[20px] w-[20px]" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!eligibility.allowed}
                          title={eligibility.reason || `Voice call ${activeConversation.personName}`}
                          onClick={() => onRequestDirectCall(activeConversation, 'voice')}
                          aria-label={`Voice call ${activeConversation.personName}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Phone className="h-[18px] w-[18px]" aria-hidden="true" />
                        </button>
                      </>
                    );
                  })()}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setShowGameMenu(false);
                        setShowHeaderMenu((prev) => !prev);
                      }}
                      aria-expanded={showHeaderMenu}
                      aria-label={`More options for ${activeConversation.personName}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#201C2B] hover:bg-black/5"
                    >
                      <MoreVertical className="h-[19px] w-[19px]" aria-hidden="true" />
                    </button>
                    {showHeaderMenu && (
                      <div
                        role="menu"
                        className="game-pop-in absolute right-0 top-11 z-30 w-44 rounded-2xl border border-[#E7E3F3] bg-white p-1.5 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            setProfileTargetConv(activeConversation);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                        >
                          <UserRound className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                          View profile
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            onReportPersonById(
                              activeConversation.personId,
                              activeConversation.personName,
                            );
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
                            setShowHeaderMenu(false);
                            onBlockPersonById(
                              activeConversation.personId,
                              activeConversation.personName,
                            );
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#D93D43] hover:bg-[#FFF0F0]"
                        >
                          <Ban className="h-4 w-4" aria-hidden="true" />
                          Block
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {activeConversation.isRequest && (
                <div className="border-b border-[#EFEBF9] bg-[#F3F0FF] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#201C2B]">
                      Message request from {activeConversation.personName}
                    </p>
                    <p className="text-xs text-[#524E5E]">
                      {activeConversation.requestNote || 'Accept to unlock chat and friend-only calls, or ignore anytime.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onIgnoreRequest(activeConversation.id)}
                      className="min-h-[40px] rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-sm font-semibold text-[#524E5E] hover:bg-[#FAF9FE]"
                    >
                      Ignore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAcceptRequest(activeConversation.id);
                        setFilterTab('chats');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Accept
                    </button>
                  </div>
                </div>
              )}

              {activeConversation.awaitingRequestAccept && !activeConversation.isRequest && (
                <div className="shrink-0 border-b border-[#EFEBF9] bg-[#F8F7FC] px-4 py-2.5 text-xs text-[#524E5E]">
                  Message request sent to <span className="font-semibold text-[#201C2B]">{activeConversation.personName}</span>. They’ll see your message in their Requests tab.
                </div>
              )}

              <div ref={messagesContainerRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4">
                {loadingMessages && activeConversation.messages.length === 0 && (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-xs text-[#716D7D]">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#E7E3F3] border-t-[#6C4CF1]" />
                    <span>Loading messages…</span>
                  </div>
                )}

                {!loadingMessages &&
                  !activeConversation.isRequest &&
                  activeConversation.messages.length === 0 && (
                    <div className="flex h-full min-h-[160px] items-center justify-center text-sm text-[#716D7D]">
                      No messages yet — say hi!
                    </div>
                  )}

                {(() => {
                  const msgs = activeConversation.messages;
                  return msgs.map((msg, idx) => {
                    const isSelf = msg.sender === 'self';
                    const isTombstone = Boolean(msg.isDeletedForEveryone);
                    const callLog = !isTombstone && !msg.isVoiceNote && !msg.mediaType
                      ? parseCallLogMessage(msg.text)
                      : null;

                    const prevMsg = idx > 0 ? msgs[idx - 1] : null;
                    const prevIsCallLog = Boolean(
                      prevMsg &&
                      !prevMsg.isDeletedForEveryone &&
                      !prevMsg.isVoiceNote &&
                      !prevMsg.mediaType &&
                      parseCallLogMessage(prevMsg.text),
                    );
                    const isFirstInGroup =
                      !prevMsg || prevIsCallLog || prevMsg.sender !== msg.sender;
                    const spacingClass = idx === 0 ? '' : isFirstInGroup ? 'mt-2.5' : 'mt-1';

                    if (callLog) {
                      const isMissedCall = callLog.status === 'missed' || callLog.status === 'declined';
                      const callTitle = formatCallLogTitle(callLog);
                      const durationLabel =
                        callLog.status === 'ended' && callLog.durationSec > 0
                          ? formatCallLogDurationLabel(callLog.durationSec)
                          : '';
                      const callSubtitle = isMissedCall
                        ? callLog.status === 'declined'
                          ? 'Declined · Tap to call back'
                          : 'Tap to call back'
                        : durationLabel || 'Call ended';
                      const outgoingMissed = isSelf && isMissedCall;
                      const bubbleSurface = isSelf
                        ? 'chat-bubble-self rounded-tr-[6px] hover:brightness-95'
                        : 'chat-bubble-other border border-[#E7E3F3] rounded-tl-[6px] hover:brightness-[0.98]';
                      const iconBadgeClass = isSelf
                        ? outgoingMissed
                          ? 'bg-[#FF6B70] text-white'
                          : 'bg-white/20 text-white'
                        : isMissedCall
                          ? 'bg-[#FFF0F0] text-[#D93D43]'
                          : 'bg-[#F3F0FF] text-[#6C4CF1]';
                      const subTextClass = isSelf ? 'chat-bubble-meta-self' : 'chat-bubble-meta-other';
                      const timeTextClass = isSelf ? 'chat-bubble-meta-self' : 'chat-bubble-meta-other';
                      const titleClass = isSelf
                        ? 'text-white'
                        : isMissedCall
                          ? 'text-[#D93D43]'
                          : 'text-[#201C2B]';
                      return (
                        <div
                          key={msg.id}
                          data-testid={`call-log-card-${msg.id}`}
                          className={`relative flex flex-col ${spacingClass} ${isSelf ? 'items-end' : 'items-start'}`}
                        >
                          <button
                            type="button"
                            onClick={() => onRequestDirectCall(activeConversation, callLog.mode)}
                            aria-label={`${callTitle} - tap to call back`}
                            className={`group flex w-full max-w-[268px] items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition-all active:scale-[0.985] cursor-pointer ${bubbleSurface}`}
                          >
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconBadgeClass}`}
                              aria-hidden="true"
                            >
                              {isMissedCall ? (
                                <PhoneMissed className="h-[19px] w-[19px]" />
                              ) : callLog.mode === 'video' ? (
                                <Video className="h-[19px] w-[19px]" />
                              ) : isSelf ? (
                                <PhoneOutgoing className="h-[18px] w-[18px]" />
                              ) : (
                                <PhoneIncoming className="h-[18px] w-[18px]" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1 pr-1">
                              <p className={`truncate text-[14px] font-semibold leading-tight ${titleClass}`}>
                                {callTitle}
                              </p>
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <span className={`truncate text-[11.5px] font-medium tabular-nums ${subTextClass}`}>
                                  {callSubtitle}
                                </span>
                                <span className={`shrink-0 text-[10.5px] font-medium tabular-nums ${timeTextClass}`}>
                                  {msg.timestamp}
                                </span>
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    }

                    const quotedContent = !isTombstone && !msg.isVoiceNote
                      ? parseQuotedReplyMessage(msg.text)
                      : { quote: null, text: msg.text };
                    const displayBody = quotedContent.text;
                    const showTranslation = !isTombstone && Boolean(translatedIds[msg.id]);
                    const canTranslate =
                      !isTombstone &&
                      !isSelf &&
                      !msg.isVoiceNote &&
                      !msg.mediaType &&
                      Boolean(displayBody) &&
                      msg.originalLanguage &&
                      msg.originalLanguage !== 'English';
                    const isBeingEdited = !isTombstone && editingMsg?.id === msg.id;
                    const isSheetSelected = actionSheetMsgId === msg.id;
                    const sharedLink =
                      !msg.isVoiceNote ? parseSharedPostLinkFromText(displayBody) : null;
                    const hasMediaCaption = Boolean(
                      msg.mediaType &&
                      displayBody &&
                      displayBody !== 'Photo' &&
                      displayBody !== 'Video' &&
                      !sharedLink,
                    );
                    const isStandaloneMedia = Boolean(
                      !isTombstone &&
                      (msg.mediaType === 'image' || msg.mediaType === 'video') &&
                      msg.mediaUrl &&
                      !sharedLink &&
                      !hasMediaCaption &&
                      !showTranslation,
                    );

                    const renderMeta = (overlay = false) => (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10.5px] leading-none tabular-nums ${
                          overlay
                            ? 'rounded-full bg-black/45 px-1.5 py-0.5 text-white/95 backdrop-blur-xs'
                            : isSelf
                              ? 'chat-bubble-meta-self'
                              : 'chat-bubble-meta-other'
                        }`}
                      >
                        {!isTombstone && msg.isEdited && (
                          <span className="italic">Edited</span>
                        )}
                        <span>{msg.timestamp}</span>
                        {isSelf && !isTombstone && (
                          <CheckCheck
                            className={`h-3.5 w-3.5 shrink-0 ${
                              msg.isSeen ? 'chat-tick-read' : overlay ? 'text-white/80' : 'chat-tick-sent'
                            }`}
                            aria-label={msg.isSeen ? 'Read' : 'Sent'}
                          />
                        )}
                      </span>
                    );

                    const handleTouchStart = (e: React.TouchEvent) => {
                      const touch = e.touches[0];
                      if (!touch) return;
                      clearLongPressTimer();
                      longPressOriginRef.current = { x: touch.clientX, y: touch.clientY };
                      longPressTimerRef.current = window.setTimeout(() => {
                        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                          try {
                            navigator.vibrate(14);
                          } catch {
                            // Ignore vibrate restrictions
                          }
                        }
                        openMessageActionSheet(msg.id);
                      }, 380);
                    };

                    const handleTouchMove = (e: React.TouchEvent) => {
                      const origin = longPressOriginRef.current;
                      const touch = e.touches[0];
                      if (!origin || !touch) return;
                      if (
                        Math.abs(touch.clientX - origin.x) > 12 ||
                        Math.abs(touch.clientY - origin.y) > 12
                      ) {
                        clearLongPressTimer();
                      }
                    };

                    const isMentionLinkMsg = Boolean(
                      !isTombstone &&
                      !msg.isVoiceNote &&
                      sharedLink &&
                      /mentioned you in/i.test(sharedLink.displayText),
                    );

                    if (isMentionLinkMsg && sharedLink) {
                      const matchedPost = !sharedLink.isStory
                        ? socialPosts.find((p) => p.id === sharedLink.postId)
                        : undefined;
                      const matchedStory = sharedLink.isStory
                        ? resolveActiveMentionedStory(socialStatuses, sharedLink.postId, msg.mediaUrl)
                        : undefined;
                      const isTextOnlyMatchedPost = Boolean(
                        matchedPost && isTextOnlyPost(matchedPost),
                      );
                      const textBg = isTextOnlyMatchedPost && matchedPost
                        ? TEXT_POST_BACKGROUNDS.find(
                            (b) => b.id === getTextPostBackgroundId(matchedPost),
                          ) ?? TEXT_POST_BACKGROUNDS[0]
                        : null;
                      const previewMediaUrl = sharedLink.isStory
                        ? matchedStory?.imageUrl
                        : msg.mediaUrl ||
                          (matchedPost && !isTextOnlyMatchedPost
                            ? matchedPost.thumbnailUrl || matchedPost.imageUrl
                            : undefined);
                      const previewIsVideo = Boolean(
                        !isTextOnlyMatchedPost &&
                        previewMediaUrl &&
                        ((!sharedLink.isStory && msg.mediaType === 'video' && msg.mediaUrl) ||
                          isVideoPostMedia(
                            previewMediaUrl,
                            matchedStory?.storagePath || matchedPost?.storagePath,
                          )),
                      );
                      const posterUrl = previewIsVideo && previewMediaUrl
                        ? getCloudinaryVideoPosterUrl(previewMediaUrl)
                        : null;
                      const hasAvailablePreview = sharedLink.isStory
                        ? Boolean(matchedStory)
                        : Boolean(previewMediaUrl || isTextOnlyMatchedPost || matchedPost);
                      const noun = sharedLink.isStory
                        ? 'story'
                        : sharedLink.isReel
                          ? 'reel'
                          : 'post';
                      const peerHandle =
                        activePerson?.username ||
                        activeConversation.personName.toLowerCase().replace(/\s+/g, '');
                      const headerLabel = isSelf
                        ? `You mentioned @${peerHandle} in your ${noun}`
                        : `Mentioned you in their ${noun}`;
                      const unavailableLabel = sharedLink.isStory
                        ? 'This story is no longer available'
                        : sharedLink.isReel
                          ? 'This reel is no longer available'
                          : 'This post is no longer available';
                      const busyToken = `${msg.id}:${sharedLink.postId}:mention`;
                      const canAddToStory = Boolean(
                        !isSelf && sharedLink.isStory && matchedStory && onRepostStatusToStory,
                      );
                      const canRepostPostFromCard = Boolean(
                        !isSelf && !sharedLink.isStory && matchedPost && onRepostPost,
                      );

                      return (
                        <div
                          key={msg.id}
                          data-testid={`mention-chat-card-${msg.id}`}
                          className={`relative flex flex-col ${spacingClass} ${
                            msg.reaction ? 'mb-3' : ''
                          } ${isSelf ? 'items-end pr-1.5' : 'items-start pl-1.5'}`}
                        >
                          <div
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={clearLongPressTimer}
                            onTouchCancel={clearLongPressTimer}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              openMessageActionSheet(msg.id);
                            }}
                            className={`flex max-w-[85%] flex-col gap-1.5 sm:max-w-[74%] select-none sm:select-text ${
                              isSelf ? 'items-end' : 'items-start'
                            } ${isSheetSelected ? 'scale-[0.98] transition-transform' : ''}`}
                          >
                            <p
                              className={`text-[12.5px] font-medium leading-snug text-[#6B6578] ${
                                isSelf ? 'text-right' : 'pl-9 text-left'
                              }`}
                            >
                              {headerLabel}
                            </p>

                            {!hasAvailablePreview ? (
                              <div
                                className={`flex items-end gap-2 ${
                                  isSelf ? 'flex-row-reverse' : 'flex-row'
                                }`}
                              >
                                {!isSelf && (
                                  <Avatar
                                    initials={activeConversation.personInitials}
                                    color={activeConversation.avatarColor}
                                    photoUrl={activeConversation.personPhotoURL}
                                    size="sm"
                                    shape="circle"
                                    alt={activeConversation.personName}
                                    className="mb-0.5 !h-7 !w-7 shrink-0"
                                  />
                                )}
                                <div
                                  data-testid={`mention-unavailable-${msg.id}`}
                                  className="rounded-[18px] border border-[#E7E3F3] bg-[#F3F1F8] px-4 py-2.5 text-[13px] font-medium leading-snug text-[#6B6578]"
                                >
                                  {unavailableLabel}
                                </div>
                              </div>
                            ) : (
                              <div
                                className={`flex items-end gap-2 ${
                                  isSelf ? 'flex-row-reverse' : 'flex-row'
                                }`}
                              >
                                {!isSelf && (
                                  <Avatar
                                    initials={activeConversation.personInitials}
                                    color={activeConversation.avatarColor}
                                    photoUrl={activeConversation.personPhotoURL}
                                    size="sm"
                                    shape="circle"
                                    alt={activeConversation.personName}
                                    className="mb-1 !h-7 !w-7 shrink-0"
                                  />
                                )}
                                <div
                                  className={`relative w-[192px] sm:w-[216px] overflow-hidden rounded-[22px] border border-black/10 bg-[#1B1824] shadow-md ${
                                    sharedLink.isStory || sharedLink.isReel
                                      ? 'aspect-[3/4]'
                                      : 'aspect-[4/5]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenSharedLink?.({
                                        postId: sharedLink.postId,
                                        isReel: sharedLink.isReel,
                                        isStory: sharedLink.isStory,
                                      })
                                    }
                                    className="relative block h-full w-full cursor-pointer text-left focus:outline-none"
                                    aria-label={
                                      sharedLink.isStory
                                        ? 'Open mentioned story'
                                        : sharedLink.isReel
                                          ? 'Open mentioned Reel'
                                          : 'Open mentioned post'
                                    }
                                  >
                                    {isTextOnlyMatchedPost && matchedPost && textBg ? (
                                      <div
                                        className={`flex h-full w-full items-center justify-center p-4 text-center ${
                                          textBg.isLight ? 'text-[#201C2B]' : 'text-white'
                                        }`}
                                        style={{ background: textBg.gradient || textBg.swatch }}
                                      >
                                        <p className="line-clamp-5 text-[15px] font-bold leading-snug">
                                          {stripCaptionMetadataTags(matchedPost.caption)}
                                        </p>
                                      </div>
                                    ) : previewIsVideo && previewMediaUrl ? (
                                      posterUrl ? (
                                        <img
                                          src={posterUrl}
                                          alt={headerLabel}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        <video
                                          src={getPlayableVideoUrl(previewMediaUrl)}
                                          muted
                                          playsInline
                                          preload="metadata"
                                          className="h-full w-full object-cover"
                                        />
                                      )
                                    ) : previewMediaUrl ? (
                                      <img
                                        src={previewMediaUrl}
                                        alt={headerLabel}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#6C4CF1] to-[#22C7B8] p-4 text-center text-white">
                                        <p className="text-sm font-semibold">{headerLabel}</p>
                                      </div>
                                    )}

                                    {/* Subtle top author pill matching Instagram preview */}
                                    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-1.5 bg-gradient-to-b from-black/55 to-transparent px-3 pt-2.5 pb-5">
                                      <span className="truncate text-[11px] font-semibold text-white/95 drop-shadow-xs">
                                        {isSelf ? `@${profile.username}` : `@${peerHandle}`}
                                      </span>
                                    </div>

                                    {previewIsVideo && (
                                      <span
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                                      >
                                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs shadow-lg">
                                          <Play className="h-5 w-5 fill-white translate-x-0.5" />
                                        </span>
                                      </span>
                                    )}
                                  </button>

                                  {(canAddToStory || canRepostPostFromCard) && (
                                    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
                                      {canAddToStory && matchedStory && onRepostStatusToStory && (
                                        <button
                                          type="button"
                                          disabled={chatRepostBusyId !== null}
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            setChatRepostBusyId(busyToken);
                                            try {
                                              await onRepostStatusToStory(matchedStory);
                                            } finally {
                                              setChatRepostBusyId(null);
                                            }
                                          }}
                                          data-testid={`chat-add-to-story-${msg.id}`}
                                          className="pointer-events-auto inline-flex min-h-[38px] max-w-full items-center justify-center gap-1.5 rounded-2xl bg-[#1E1C28]/88 px-4 py-2 text-[13px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-[#1E1C28] active:scale-[0.97] disabled:opacity-65 cursor-pointer"
                                        >
                                          <span className="truncate">
                                            {chatRepostBusyId === busyToken
                                              ? 'Adding…'
                                              : 'Add to your story'}
                                          </span>
                                        </button>
                                      )}
                                      {canRepostPostFromCard && matchedPost && onRepostPost && (
                                        <button
                                          type="button"
                                          disabled={chatRepostBusyId !== null}
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            setChatRepostBusyId(busyToken);
                                            try {
                                              await onRepostPost(matchedPost);
                                            } finally {
                                              setChatRepostBusyId(null);
                                            }
                                          }}
                                          data-testid={`chat-repost-mention-${msg.id}`}
                                          className="pointer-events-auto inline-flex min-h-[38px] max-w-full items-center justify-center gap-1.5 rounded-2xl bg-[#1E1C28]/88 px-4 py-2 text-[13px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-[#1E1C28] active:scale-[0.97] disabled:opacity-65 cursor-pointer"
                                        >
                                          <Repeat2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                          <span className="truncate">
                                            {chatRepostBusyId === busyToken
                                              ? 'Posting…'
                                              : 'Repost'}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            <div className={isSelf ? 'pr-0.5' : 'pl-9'}>
                              {renderMeta(false)}
                            </div>

                            {msg.reaction && (
                              <span
                                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-[#E7E3F3] bg-white px-1.5 text-xs shadow-sm ${
                                  isSelf ? 'mr-1' : 'ml-9'
                                }`}
                              >
                                {msg.reaction}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className={`relative flex flex-col ${spacingClass} ${
                          !isTombstone && msg.reaction ? 'mb-3' : ''
                        } ${isSelf ? 'items-end pr-1.5' : 'items-start pl-1.5'}`}
                      >
                        <div
                          onTouchStart={handleTouchStart}
                          onTouchMove={handleTouchMove}
                          onTouchEnd={clearLongPressTimer}
                          onTouchCancel={clearLongPressTimer}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            openMessageActionSheet(msg.id);
                          }}
                          className={`relative max-w-[85%] sm:max-w-[74%] select-none sm:select-text transition-transform duration-150 ${
                            isSheetSelected ? 'scale-[0.98]' : ''
                          }`}
                        >
                          {isTombstone ? (
                            <div className={`inline-flex items-center gap-2 rounded-2xl px-3 py-2 text-[13px] italic ${
                              isSelf ? 'chat-bubble-self opacity-85' : 'chat-bubble-other opacity-85'
                            }`}>
                              <Ban className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                              <span>
                                {isSelf ? 'You deleted this message' : 'This message was deleted'}
                              </span>
                              <span className="ml-1 self-end">{renderMeta(false)}</span>
                            </div>
                          ) : (
                            <div
                              className={`relative rounded-[14px] text-[14.5px] leading-[1.35] transition-shadow cursor-pointer ${
                                isSelf ? 'chat-bubble-self' : 'chat-bubble-other'
                              } ${
                                isFirstInGroup
                                  ? isSelf
                                    ? 'chat-bubble-tail-self'
                                    : 'chat-bubble-tail-other'
                                  : ''
                              } ${
                                msg.mediaType
                                  ? 'p-1'
                                  : 'px-3 pt-1.5 pb-1.5'
                              } ${isBeingEdited ? 'ring-2 ring-[#FFC857] ring-offset-1' : ''} ${
                                isSheetSelected ? 'ring-2 ring-[#6C4CF1]/80 ring-offset-1' : ''
                              }`}
                            >
                              {quotedContent.quote && (
                                <div
                                  className={`mb-1.5 rounded-lg border-l-[3px] px-2.5 py-1 text-xs ${
                                    isSelf
                                      ? 'border-white/75 bg-black/15 text-white/95'
                                      : 'border-[#6C4CF1] bg-black/10 text-inherit'
                                  }`}
                                >
                                  <span className="block font-semibold truncate">
                                    {quotedContent.quote.name}
                                  </span>
                                  <span className="block truncate opacity-80">
                                    {quotedContent.quote.snippet}
                                  </span>
                                </div>
                              )}
                              {(() => {
                                if (msg.isVoiceNote) {
                                  return (
                                    <div className="space-y-1">
                                      <VoiceNotePlayer
                                        src={msg.text}
                                        durationLabel={msg.voiceDuration}
                                        isSelf={isSelf}
                                      />
                                      <div className="flex justify-end pr-0.5">{renderMeta(false)}</div>
                                    </div>
                                  );
                                }
                                if (sharedLink && msg.mediaType === 'image' && msg.mediaUrl) {
                                  const matchedPost = !sharedLink.isStory
                                    ? socialPosts.find((p) => p.id === sharedLink.postId)
                                    : undefined;
                                  const matchedStory = sharedLink.isStory
                                    ? resolveActiveMentionedStory(
                                        socialStatuses,
                                        sharedLink.postId,
                                        msg.mediaUrl,
                                      )
                                    : undefined;
                                  if (sharedLink.isStory && !matchedStory) {
                                    return (
                                      <div className="space-y-1">
                                        <p
                                          className={`text-[13px] font-medium italic leading-snug ${
                                            isSelf ? 'text-white/85' : 'text-[#6B6578]'
                                          }`}
                                        >
                                          This story is no longer available
                                        </p>
                                        <div className="flex justify-end">{renderMeta(false)}</div>
                                      </div>
                                    );
                                  }
                                  const canRepostFromChat =
                                    !isSelf &&
                                    Boolean(
                                      (matchedPost && onRepostPost) ||
                                        (matchedStory && onRepostStatusToStory),
                                    );
                                  const busyToken = `${msg.id}:${sharedLink.postId}`;
                                  return (
                                    <div className="block w-full max-w-[260px] overflow-hidden rounded-[10px] text-left">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onOpenSharedLink?.({
                                            postId: sharedLink.postId,
                                            isReel: sharedLink.isReel,
                                            isStory: sharedLink.isStory,
                                          });
                                        }}
                                        className="relative block w-full overflow-hidden rounded-[10px] bg-black focus:outline-none cursor-pointer"
                                      >
                                        <img
                                          src={msg.mediaUrl}
                                          alt={
                                            sharedLink.displayText ||
                                            (sharedLink.isStory
                                              ? 'Mentioned story thumbnail'
                                              : sharedLink.isReel
                                                ? 'Shared Reel thumbnail'
                                                : 'Shared post thumbnail')
                                          }
                                          className="max-h-[260px] w-full object-cover"
                                        />
                                        {sharedLink.isReel && (
                                          <span
                                            aria-hidden="true"
                                            className="absolute inset-0 flex items-center justify-center bg-black/25"
                                          >
                                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white shadow-lg backdrop-blur-xs">
                                              <Play className="h-5 w-5 fill-white translate-x-0.5" />
                                            </span>
                                          </span>
                                        )}
                                      </button>
                                      <div className="px-2 pt-2 pb-1 space-y-1.5">
                                        {sharedLink.displayText && (
                                          <p className="text-[13.5px] font-medium leading-snug break-words">
                                            {sharedLink.displayText}
                                          </p>
                                        )}
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onOpenSharedLink?.({
                                                  postId: sharedLink.postId,
                                                  isReel: sharedLink.isReel,
                                                  isStory: sharedLink.isStory,
                                                })
                                              }
                                              className={`inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 cursor-pointer ${
                                                isSelf ? 'text-white/95' : 'text-[#6C4CF1]'
                                              }`}
                                            >
                                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                              {sharedLink.isStory
                                                ? 'View story'
                                                : sharedLink.isReel
                                                  ? 'Watch Reel'
                                                  : 'Open post'}
                                            </button>
                                            {canRepostFromChat && matchedPost && onRepostPost && (
                                              <button
                                                type="button"
                                                disabled={chatRepostBusyId !== null}
                                                onClick={async () => {
                                                  setChatRepostBusyId(busyToken);
                                                  try {
                                                    await onRepostPost(matchedPost);
                                                  } finally {
                                                    setChatRepostBusyId(null);
                                                  }
                                                }}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 cursor-pointer"
                                              >
                                                <Repeat2 className="h-3 w-3" aria-hidden="true" />
                                                {chatRepostBusyId === busyToken ? 'Posting…' : 'Repost'}
                                              </button>
                                            )}
                                            {canRepostFromChat && matchedStory && onRepostStatusToStory && (
                                              <button
                                                type="button"
                                                disabled={chatRepostBusyId !== null}
                                                onClick={async () => {
                                                  setChatRepostBusyId(busyToken);
                                                  try {
                                                    await onRepostStatusToStory(matchedStory);
                                                  } finally {
                                                    setChatRepostBusyId(null);
                                                  }
                                                }}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 cursor-pointer"
                                              >
                                                <PlusCircle className="h-3 w-3" aria-hidden="true" />
                                                {chatRepostBusyId === busyToken ? 'Adding…' : 'Add to story'}
                                              </button>
                                            )}
                                          </div>
                                          {renderMeta(false)}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }
                                if (msg.mediaType === 'image' && msg.mediaUrl) {
                                  return (
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() => setLightboxImageUrl(msg.mediaUrl || null)}
                                        aria-label="Open full photo"
                                        className="block overflow-hidden rounded-[10px] focus:outline-none"
                                      >
                                        <img
                                          src={msg.mediaUrl}
                                          alt={displayBody && displayBody !== 'Photo' ? displayBody : 'Shared photo'}
                                          className="max-h-[320px] w-full max-w-[260px] rounded-[10px] object-cover"
                                        />
                                      </button>
                                      {isStandaloneMedia && (
                                        <div className="pointer-events-none absolute bottom-1.5 right-1.5">
                                          {renderMeta(true)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                                if (msg.mediaType === 'video' && msg.mediaUrl) {
                                  return (
                                    <div className="relative">
                                      <video
                                        src={getPlayableVideoUrl(msg.mediaUrl)}
                                        poster={getCloudinaryVideoPosterUrl(msg.mediaUrl) ?? undefined}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        onError={(e) => {
                                          if (
                                            msg.mediaUrl &&
                                            e.currentTarget.currentSrc !== msg.mediaUrl &&
                                            e.currentTarget.dataset.rawFallback !== '1'
                                          ) {
                                            e.currentTarget.dataset.rawFallback = '1';
                                            e.currentTarget.src = msg.mediaUrl;
                                          }
                                        }}
                                        className="max-h-[320px] w-full max-w-[260px] rounded-[10px] bg-black"
                                      />
                                      {isStandaloneMedia && (
                                        <div className="pointer-events-none absolute top-2 right-2">
                                          {renderMeta(true)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                                if (sharedLink) {
                                  const matchedPost = !sharedLink.isStory
                                    ? socialPosts.find((p) => p.id === sharedLink.postId)
                                    : undefined;
                                  const matchedStory = sharedLink.isStory
                                    ? resolveActiveMentionedStory(
                                        socialStatuses,
                                        sharedLink.postId,
                                        msg.mediaUrl,
                                      )
                                    : undefined;
                                  if (sharedLink.isStory && !matchedStory) {
                                    return (
                                      <div className="space-y-1">
                                        <p
                                          className={`text-[13px] font-medium italic leading-snug ${
                                            isSelf ? 'text-white/85' : 'text-[#6B6578]'
                                          }`}
                                        >
                                          This story is no longer available
                                        </p>
                                        <div className="flex justify-end">{renderMeta(false)}</div>
                                      </div>
                                    );
                                  }
                                  const busyToken = `${msg.id}:${sharedLink.postId}:txt`;
                                  return (
                                    <div className="space-y-1.5">
                                      {sharedLink.displayText && (
                                        <p className="break-words">{sharedLink.displayText}</p>
                                      )}
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenSharedLink?.({
                                                postId: sharedLink.postId,
                                                isReel: sharedLink.isReel,
                                                isStory: sharedLink.isStory,
                                              })
                                            }
                                            className={`inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 cursor-pointer ${
                                              isSelf ? 'text-white/95' : 'text-[#6C4CF1]'
                                            }`}
                                          >
                                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            {sharedLink.isStory
                                              ? 'View story'
                                              : sharedLink.isReel
                                                ? 'Watch Reel'
                                                : 'Open post'}
                                          </button>
                                          {!isSelf && matchedPost && onRepostPost && (
                                            <button
                                              type="button"
                                              disabled={chatRepostBusyId !== null}
                                              onClick={async () => {
                                                setChatRepostBusyId(busyToken);
                                                try {
                                                  await onRepostPost(matchedPost);
                                                } finally {
                                                  setChatRepostBusyId(null);
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 cursor-pointer"
                                            >
                                              <Repeat2 className="h-3 w-3" aria-hidden="true" />
                                              {chatRepostBusyId === busyToken ? 'Posting…' : 'Repost'}
                                            </button>
                                          )}
                                          {!isSelf && matchedStory && onRepostStatusToStory && (
                                            <button
                                              type="button"
                                              disabled={chatRepostBusyId !== null}
                                              onClick={async () => {
                                                setChatRepostBusyId(busyToken);
                                                try {
                                                  await onRepostStatusToStory(matchedStory);
                                                } finally {
                                                  setChatRepostBusyId(null);
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 cursor-pointer"
                                            >
                                              <PlusCircle className="h-3 w-3" aria-hidden="true" />
                                              {chatRepostBusyId === busyToken ? 'Adding…' : 'Add to story'}
                                            </button>
                                          )}
                                        </div>
                                        {renderMeta(false)}
                                      </div>
                                    </div>
                                  );
                                }
                                return (
                                  <div className="flex flex-wrap items-end gap-x-2.5 gap-y-0.5">
                                    <span className="min-w-0 break-words whitespace-pre-wrap">
                                      {displayBody}
                                    </span>
                                    <span className="ml-auto translate-y-[2px]">
                                      {renderMeta(false)}
                                    </span>
                                  </div>
                                );
                              })()}
                              {hasMediaCaption && (
                                <div className="flex flex-wrap items-end gap-x-2.5 px-2 pt-1.5 pb-1">
                                  <span className="min-w-0 text-[14px] break-words">
                                    {displayBody}
                                  </span>
                                  <span className="ml-auto translate-y-[2px]">
                                    {renderMeta(false)}
                                  </span>
                                </div>
                              )}
                              {showTranslation && canTranslate && (
                                <p className={`mt-1.5 border-t pt-1.5 text-[13.5px] ${
                                  isSelf ? 'border-white/20 text-white/90' : 'border-black/10 opacity-85'
                                }`}>
                                  {getLoopTranslateText(displayBody, msg.originalLanguage || 'English')}
                                </p>
                              )}
                            </div>
                          )}

                          {!isTombstone && msg.reaction && (
                            <button
                              type="button"
                              onClick={() => openMessageActionSheet(msg.id)}
                              aria-label={`Change reaction (${msg.reaction})`}
                              className={`absolute -bottom-3 z-10 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border border-[#E7E3F3] bg-white px-1 text-[12px] shadow-sm transition-transform hover:scale-110 ${
                                isSelf ? 'right-1.5' : 'left-1.5'
                              }`}
                            >
                              {msg.reaction}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              {/* Hidden file inputs for mobile gallery & direct camera capture */}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => void handleMediaFileSelected(e)}
              />
              <input
                ref={cameraPhotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => void handleMediaFileSelected(e, 'image')}
              />
              <input
                ref={cameraVideoInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                className="hidden"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => void handleMediaFileSelected(e, 'video')}
              />

              {!activeConversation.isRequest && uploadingMedia && (
                <div className="flex shrink-0 items-center gap-2 border-t border-[#E4DFF3] bg-[#F3F0FF] px-3.5 py-2 text-xs font-semibold text-[#6C4CF1]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{uploadingMedia === 'video' ? 'Sending video…' : 'Sending photo…'}</span>
                </div>
              )}

              {!activeConversation.isRequest && mediaError && (
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#F5C5C7] bg-[#FFF4F4] px-3.5 py-2 text-xs font-medium text-[#B4232A]">
                  <span>{mediaError}</span>
                  <button
                    type="button"
                    onClick={() => setMediaError(null)}
                    aria-label="Dismiss media error"
                    className="shrink-0 rounded p-0.5 hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {!activeConversation.isRequest && voiceError && (
                <div className="flex items-center justify-between gap-2 border-t border-[#F5C5C7] bg-[#FFF4F4] px-3.5 py-2 text-xs font-medium text-[#B4232A]">
                  <span>{voiceError}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    aria-label="Dismiss voice error"
                    className="shrink-0 rounded p-0.5 hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {!activeConversation.isRequest && recordingState !== 'idle' ? (
                <div className="flex w-full min-w-0 shrink-0 items-center justify-between gap-2 border-t border-[#EFEBF9] bg-white px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:p-3.5">
                  <button
                    type="button"
                    onClick={cancelVoiceRecording}
                    disabled={recordingState === 'uploading'}
                    aria-label="Cancel voice note"
                    className="inline-flex h-11 items-center gap-1.5 rounded-[14px] border border-[#F5C5C7] bg-[#FFF4F4] px-3 text-xs font-semibold text-[#B4232A] hover:bg-[#FFE6E7] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Cancel
                  </button>

                  <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                    {recordingState === 'uploading' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#6C4CF1]" aria-hidden="true" />
                        <span className="text-sm font-semibold text-[#201C2B]">Sending voice…</span>
                      </>
                    ) : (
                      <>
                        <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B70] animate-pulse" aria-hidden="true" />
                        <span className="text-sm font-semibold tabular-nums text-[#201C2B]">
                          {formatRecDuration(recordingSeconds)}
                        </span>
                        <span className="hidden sm:inline text-xs text-[#716D7D]">Recording…</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={stopAndSendVoiceRecording}
                    disabled={recordingState === 'uploading'}
                    aria-label="Stop and send voice note"
                    className="inline-flex h-11 items-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Send</span>
                  </button>
                </div>
              ) : (
                !activeConversation.isRequest && (
                  <div className="chat-composer-bar shrink-0 relative px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:px-2.5 lg:pb-2.5">
                    {replyingToMsg && !editingMsg && (
                      <div
                        data-testid="chat-reply-banner"
                        className="mb-1.5 flex items-center justify-between gap-2 rounded-2xl border border-[#E4DFF3]/70 bg-white px-3.5 py-2 text-xs shadow-sm"
                      >
                        <div className="min-w-0 flex items-center gap-2 text-[#4B3A99]">
                          <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-[#6C4CF1]" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block font-semibold truncate">
                              Replying to {replyingToMsg.senderName}
                            </span>
                            <span className="block truncate text-[11px] text-[#716D7D]">
                              {replyingToMsg.snippet}
                            </span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingToMsg(null)}
                          aria-label="Cancel reply"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#524E5E] hover:bg-black/5"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                    {editingMsg && (
                      <div className="mb-1.5 flex items-center justify-between gap-2 rounded-2xl border border-[#E4DFF3]/70 bg-white px-3.5 py-2 text-xs shadow-sm">
                        <div className="flex min-w-0 items-center gap-2 text-[#6C4CF1]">
                          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate font-semibold">
                            Editing message (only before seen)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          aria-label="Cancel editing message"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#524E5E] hover:bg-black/5"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                    {showEmojiTray && (
                      <div
                        role="menu"
                        aria-label="Quick emojis"
                        className="game-pop-in mb-1.5 flex items-center gap-1 overflow-x-auto rounded-2xl border border-[#E7E3F3]/70 bg-white px-2.5 py-1.5 shadow-lg"
                      >
                        {['😊', '😂', '❤️', '🙏', '👍', '🔥', '😍', '🥺', '😅', '🎉', '✨', '😎'].map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setDraft((prev) => `${prev}${em}`);
                              replyInputRef.current?.focus();
                            }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 hover:bg-black/5 active:scale-95"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                    {showCameraMenu && !editingMsg && (
                      <div
                        role="menu"
                        className="game-pop-in absolute bottom-[calc(100%+0.35rem)] right-14 z-30 w-48 rounded-2xl border border-[#E7E3F3] bg-white p-1.5 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowCameraMenu(false);
                            setCameraModalMode('photo');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                        >
                          <Camera className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                          Camera photo
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowCameraMenu(false);
                            setCameraModalMode('video');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                        >
                          <Video className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                          Camera video
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowCameraMenu(false);
                            galleryInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                        >
                          <Paperclip className="h-4 w-4 -rotate-45 text-[#6C4CF1]" aria-hidden="true" />
                          Gallery
                        </button>
                      </div>
                    )}
                    <form
                      onSubmit={handleSend}
                      className="flex w-full min-w-0 shrink-0 items-end gap-2"
                    >
                      <div className="chat-composer-pill flex min-w-0 flex-1 items-center gap-0.5 rounded-full px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowCameraMenu(false);
                            setShowEmojiTray((prev) => !prev);
                          }}
                          aria-expanded={showEmojiTray}
                          aria-label="Toggle emoji picker"
                          title="Emoji"
                          className="chat-composer-pill-icon inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors"
                        >
                          <Smile className="h-[22px] w-[22px]" aria-hidden="true" />
                        </button>
                        <label htmlFor="chat-reply-input" className="sr-only">
                          {editingMsg ? 'Edit message' : 'Message'}
                        </label>
                        <input
                          ref={replyInputRef}
                          id="chat-reply-input"
                          type="text"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onFocus={() => setShowEmojiTray(false)}
                          placeholder={editingMsg ? 'Update your message…' : 'Message'}
                          className="min-h-[38px] min-w-0 w-full flex-1 bg-transparent px-1.5 text-[15.5px] placeholder:opacity-65 focus:outline-none"
                        />
                        {!editingMsg && (
                          <button
                            type="button"
                            disabled={uploadingMedia !== null}
                            onClick={() => {
                              setShowEmojiTray(false);
                              setShowCameraMenu((prev) => !prev);
                            }}
                            aria-expanded={showCameraMenu}
                            aria-label="Open camera or gallery"
                            title="Camera or gallery"
                            className="chat-composer-pill-icon inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-45"
                          >
                            <Camera className="h-[21px] w-[21px]" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {draft.trim().length > 0 || editingMsg ? (
                        <button
                          type="submit"
                          aria-label={editingMsg ? 'Save edited message' : 'Send message'}
                          className="chat-send-fab inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
                        >
                          {editingMsg ? (
                            <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Send className="h-5 w-5 shrink-0 translate-x-[1px]" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingMedia !== null}
                          onClick={() => {
                            setShowCameraMenu(false);
                            setShowEmojiTray(false);
                            void startVoiceRecording();
                          }}
                          aria-label="Record voice note"
                          title="Voice note"
                          className="chat-send-fab inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-45"
                        >
                          <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                        </button>
                      )}
                    </form>
                  </div>
                )
              )}
            </>
          )}
        </section>
      </div>

      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-chat-modal-title"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E7E3F3] bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="new-chat-modal-title" className="font-display text-xl font-semibold text-[#201C2B]">
                  {isLiveMode ? 'All logged-in people' : 'Start a new conversation'}
                </h2>
                <p className="mt-1 text-sm text-[#716D7D]">
                  {isLiveMode
                    ? `Send a Facebook-style friend request or start a chat (${availablePeopleForNewChat.length} shown).`
                    : `Add friends or start a conversation (${availablePeopleForNewChat.length} members).`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isLiveMode && onRefreshPeople && (
                  <button
                    type="button"
                    onClick={onRefreshPeople}
                    disabled={loadingPeople}
                    aria-label="Refresh logged-in people"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E3F3] text-[#524E5E] hover:bg-[#F3F0FF] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loadingPeople ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNewChatOpen(false)}
                  aria-label="Close new conversation dialog"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="relative">
              <label htmlFor="new-chat-search" className="sr-only">
                Search people by name or @username
              </label>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#716D7D]"
                aria-hidden="true"
              />
              <input
                id="new-chat-search"
                type="search"
                value={newChatQuery}
                onChange={(e) => setNewChatQuery(e.target.value)}
                placeholder="Search by name, @username, or country…"
                className="min-h-[44px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] pl-10 pr-4 text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="max-h-[380px] divide-y divide-[#F1EEF8] overflow-y-auto rounded-2xl border border-[#E7E3F3]">
              {loadingPeople && availablePeopleForNewChat.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#716D7D]">
                  Loading signed-in members…
                </div>
              ) : availablePeopleForNewChat.length === 0 ? (
                <div className="p-6 text-center space-y-2 text-sm text-[#716D7D]">
                  <p>
                    {newChatQuery.trim()
                      ? `No people matched “${newChatQuery.trim()}”.`
                      : 'No other signed-in members found yet.'}
                  </p>
                  {newChatQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setNewChatQuery('')}
                      className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              ) : (
                availablePeopleForNewChat.map(({ person, existingConversation }) => {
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
                    <div
                      key={person.id}
                      className="flex flex-col gap-2.5 p-3.5 hover:bg-[#F8F7FC] transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0 sm:flex-1">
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
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#201C2B]">
                              {person.name}
                            </p>
                            {status === 'friend' && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#F1FBF6] px-1.5 py-0.5 text-[11px] font-semibold text-[#175B40]">
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                Friends
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#716D7D]">
                            {person.username ? `@${person.username} · ` : ''}
                            {person.regionLabel}
                            {person.interests.length > 0
                              ? ` · ${person.interests.slice(0, 2).join(', ')}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pl-12 sm:pl-0 sm:shrink-0">
                        {status === 'incoming_pending' && incomingMatch && (
                          <>
                            <button
                              type="button"
                              onClick={() => onAcceptFriendRequest?.(incomingMatch)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#2BAE7B] px-3 text-xs font-semibold text-white hover:bg-[#239367] whitespace-nowrap"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectFriendRequest?.(incomingMatch.id)}
                              className="inline-flex min-h-[36px] items-center rounded-xl border border-[#DDD7EE] bg-white px-2.5 text-xs font-semibold text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43] whitespace-nowrap"
                            >
                              Decline
                            </button>
                          </>
                        )}

                        {status === 'outgoing_pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (outgoingReqId && onCancelFriendRequest) {
                                onCancelFriendRequest(outgoingReqId);
                              }
                            }}
                            disabled={!onCancelFriendRequest}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#CBEEDA] bg-[#F1FBF6] px-3 text-xs font-semibold text-[#175B40] hover:bg-[#E4F7ED] whitespace-nowrap disabled:opacity-75"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Requested
                          </button>
                        )}

                        {status === 'none' && onSendFriendRequest && (
                          <button
                            type="button"
                            onClick={() => onSendFriendRequest(person.id)}
                            aria-label={`Add friend ${person.name}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add friend
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setNewChatOpen(false);
                            setFilterTab(existingConversation?.isRequest ? 'requests' : 'chats');
                            onStartConversationWithPerson(person);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] hover:text-[#6C4CF1] whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                          {existingConversation ? 'Open chat' : 'Chat'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
      {copiedNotice && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#201C2B] px-4 py-1.5 text-xs font-semibold text-white shadow-lg"
        >
          Message copied
        </div>
      )}
      {actionSheetMsgId && activeConversation && (() => {
        const sheetMsg = activeConversation.messages.find((m) => m.id === actionSheetMsgId);
        if (!sheetMsg) return null;
        const isSelf = sheetMsg.sender === 'self';
        const isTombstone = Boolean(sheetMsg.isDeletedForEveryone);
        const quoted = !isTombstone && !sheetMsg.isVoiceNote ? parseQuotedReplyMessage(sheetMsg.text) : { quote: null, text: sheetMsg.text };
        const plainText = sheetMsg.isVoiceNote
          ? 'Voice note'
          : sheetMsg.mediaType === 'image' && quoted.text === 'Photo'
            ? 'Photo'
            : sheetMsg.mediaType === 'video' && quoted.text === 'Video'
              ? 'Video'
              : quoted.text;
        const canTranslate =
          !isTombstone &&
          !isSelf &&
          !sheetMsg.isVoiceNote &&
          !sheetMsg.mediaType &&
          Boolean(quoted.text) &&
          sheetMsg.originalLanguage &&
          sheetMsg.originalLanguage !== 'English';
        const canEdit =
          isSelf &&
          !isTombstone &&
          !sheetMsg.isVoiceNote &&
          !sheetMsg.mediaType &&
          !sheetMsg.isSeen &&
          Boolean(onEditMessage);
        const hasMoreOptions = Boolean(canTranslate || canEdit);
        const deletableMediaUrl = sheetMsg.isVoiceNote ? sheetMsg.text : sheetMsg.mediaUrl || undefined;
        const showTranslation = Boolean(translatedIds[sheetMsg.id]);

        const handleCopy = async () => {
          try {
            if (navigator.clipboard?.writeText && plainText) {
              await navigator.clipboard.writeText(plainText);
            }
          } catch {
            // Clipboard unavailable
          }
          setCopiedNotice(true);
          if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
          copiedTimerRef.current = window.setTimeout(() => setCopiedNotice(false), 1800);
          closeMessageActionSheet();
        };

        return (
          <div
            data-testid="chat-message-action-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Message actions"
            onClick={closeMessageActionSheet}
            className="fixed inset-0 z-50 flex flex-col justify-end bg-[#120F1C]/55 backdrop-blur-[4px]"
          >
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5">
              {!isTombstone && (
                <div
                  role="group"
                  aria-label="Choose a reaction"
                  onClick={(e) => e.stopPropagation()}
                  className="game-pop-in flex flex-wrap items-center justify-center gap-1 rounded-full bg-[#24212E] px-2.5 py-2 shadow-2xl border border-white/10"
                >
                  {(showAllReactionsInSheet ? MESSAGE_REACTIONS : MESSENGER_QUICK_REACTIONS).map((item) => {
                    const selected = sheetMsg.reaction === item.emoji;
                    return (
                      <button
                        key={item.emoji}
                        type="button"
                        aria-label={`${item.label}${selected ? ' (remove reaction)' : ''}`}
                        aria-pressed={selected}
                        onClick={() => {
                          onReactMessage(
                            activeConversation.id,
                            sheetMsg.id,
                            selected ? '' : item.emoji,
                          );
                          closeMessageActionSheet();
                        }}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-[24px] transition-transform hover:scale-125 active:scale-95 ${
                          selected ? 'bg-white/20 ring-1 ring-white/50' : 'hover:bg-white/10'
                        }`}
                      >
                        <span aria-hidden="true">{item.emoji}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label={showAllReactionsInSheet ? 'Show fewer reactions' : 'More reactions'}
                    onClick={() => setShowAllReactionsInSheet((prev) => !prev)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                  >
                    {showAllReactionsInSheet ? (
                      <X className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}

              <div
                onClick={(e) => e.stopPropagation()}
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug shadow-xl ${
                  isTombstone
                    ? 'bg-[#2B2738] text-white/75 italic'
                    : isSelf
                      ? 'bg-[#6C4CF1] text-white'
                      : 'bg-white text-[#201C2B]'
                }`}
              >
                <p className="line-clamp-4 break-words">
                  {isTombstone
                    ? isSelf
                      ? 'You deleted a message'
                      : 'This message was deleted'
                    : plainText || 'Message'}
                </p>
              </div>
            </div>

            {showMoreInSheet && hasMoreOptions && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-3 mb-2 rounded-2xl border border-white/10 bg-[#24212E] p-1.5 text-white shadow-2xl"
              >
                {canTranslate && (
                  <button
                    type="button"
                    onClick={() => {
                      toggleTranslate(sheetMsg.id);
                      closeMessageActionSheet();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium hover:bg-white/10"
                  >
                    <Languages className="h-4 w-4 text-[#A794FF]" aria-hidden="true" />
                    {showTranslation ? 'Hide translation' : 'Translate message'}
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      handleStartEdit(sheetMsg.id, quoted.text);
                      closeMessageActionSheet();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium hover:bg-white/10"
                  >
                    <Pencil className="h-4 w-4 text-[#FFC857]" aria-hidden="true" />
                    Edit message
                  </button>
                )}
              </div>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full border-t border-white/10 bg-[#1B1824] px-2 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] text-white"
            >
              <div className="mx-auto grid max-w-md grid-cols-4 items-center gap-1">
                <button
                  type="button"
                  disabled={isTombstone}
                  onClick={() => {
                    setEditingMsg(null);
                    setReplyingToMsg({
                      id: sheetMsg.id,
                      senderName: isSelf ? 'Yourself' : activeConversation.personName,
                      snippet: plainText || 'Message',
                    });
                    closeMessageActionSheet();
                    window.setTimeout(() => replyInputRef.current?.focus(), 0);
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10 disabled:opacity-35"
                >
                  <CornerUpLeft className="h-5 w-5 text-[#FF5C8A]" aria-hidden="true" />
                  <span>Reply</span>
                </button>
                <button
                  type="button"
                  disabled={isTombstone || sheetMsg.isVoiceNote}
                  onClick={() => void handleCopy()}
                  className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10 disabled:opacity-35"
                >
                  <Copy className="h-5 w-5 text-[#FF5C8A]" aria-hidden="true" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  disabled={!onDeleteMessageForEveryone && !onDeleteMessageForMe}
                  onClick={() => {
                    closeMessageActionSheet();
                    setDeleteTarget({
                      id: sheetMsg.id,
                      sender: sheetMsg.sender,
                      isVoiceNote: Boolean(sheetMsg.isVoiceNote),
                      mediaType: sheetMsg.mediaType,
                      isDeletedForEveryone: isTombstone,
                      mediaUrl: deletableMediaUrl,
                    });
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10 disabled:opacity-35"
                >
                  <Trash2 className="h-5 w-5 text-[#FF6B70]" aria-hidden="true" />
                  <span>{isTombstone ? 'Remove' : 'Delete'}</span>
                </button>
                <button
                  type="button"
                  disabled={!hasMoreOptions}
                  onClick={() => setShowMoreInSheet((prev) => !prev)}
                  className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium hover:bg-white/10 disabled:opacity-35 ${
                    showMoreInSheet ? 'bg-white/15' : ''
                  }`}
                >
                  <Menu className="h-5 w-5 text-[#FF5C8A]" aria-hidden="true" />
                  <span>More</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {deleteTarget && activeConversation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-message-dialog-title"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-[22px] border border-[#E7E3F3] bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h2
                id="delete-message-dialog-title"
                className="font-display text-lg font-semibold text-[#201C2B]"
              >
                {deleteTarget.isDeletedForEveryone
                  ? 'Remove deleted message?'
                  : deleteTarget.isVoiceNote
                    ? 'Delete voice message?'
                    : deleteTarget.mediaType === 'video'
                      ? 'Delete video?'
                      : deleteTarget.mediaType === 'image'
                        ? 'Delete photo?'
                        : 'Delete message?'}
              </h2>
              <p className="text-sm text-[#716D7D]">
                {deleteTarget.isDeletedForEveryone
                  ? 'This will remove the deleted message notice from your chat view.'
                  : deleteTarget.sender === 'self'
                    ? 'Delete for everyone shows a deleted notice in chat. Delete for me hides it only for you.'
                    : 'This will remove the message only from your chat view.'}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {deleteTarget.sender === 'self' &&
                !deleteTarget.isDeletedForEveryone &&
                onDeleteMessageForEveryone && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = deleteTarget;
                      setDeleteTarget(null);
                      if (editingMsg?.id === target.id) {
                        setEditingMsg(null);
                        setDraft('');
                      }
                      onDeleteMessageForEveryone(
                        activeConversation.id,
                        target.id,
                        target.mediaUrl,
                      );
                    }}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#D93D43] px-4 text-sm font-semibold text-white hover:bg-[#B82F35]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete for everyone
                  </button>
                )}

              {onDeleteMessageForMe && (
                <button
                  type="button"
                  onClick={() => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    if (editingMsg?.id === target.id) {
                      setEditingMsg(null);
                      setDraft('');
                    }
                    onDeleteMessageForMe(activeConversation.id, target.id);
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[14px] border border-[#DDD7EE] bg-white px-4 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                >
                  {deleteTarget.isDeletedForEveryone ? 'Remove for me' : 'Delete for me'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-[14px] px-4 text-sm font-semibold text-[#716D7D] hover:bg-[#F8F7FC]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full photo preview"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            aria-label="Close photo preview"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Full screen shared photo"
            className="max-h-[90dvh] max-w-[95vw] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
      {chatPhotoEditor && (
        <PhotoEditorModal
          sourceImage={chatPhotoEditor.image}
          title="Edit chat photo"
          applyLabel="Send photo"
          maxDimension={1280}
          onCancel={() => setChatPhotoEditor(null)}
          onApply={async ({ image, suggestedCaption, musicId, musicLabel }) => {
            const targetConversationId = chatPhotoEditor.conversationId;
            setChatPhotoEditor(null);
            setUploadingMedia('image');
            setMediaError(null);
            const label = appendCustomMusicTagToCaption(
              suggestedCaption || 'Photo',
              musicId ?? null,
              musicLabel ?? null,
            );
            try {
              if (!isLiveMode) {
                onSendMessage(targetConversationId, label || 'Photo', false, undefined, {
                  type: 'image',
                  url: image.previewDataUrl,
                });
                return;
              }
              const docId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
              const { downloadUrl } = await uploadCompressedImageToStorage({
                blob: image.blob,
                folder: 'chat_images',
                uid: selfUid || 'user',
                docId,
              });
              onSendMessage(targetConversationId, label || 'Photo', false, undefined, {
                type: 'image',
                url: downloadUrl,
              });
            } catch (err) {
              setMediaError(
                err instanceof Error
                  ? err.message
                  : 'Could not send this edited photo. Please try again.',
              );
            } finally {
              setUploadingMedia(null);
            }
          }}
        />
      )}

      {profileTargetConv && (() => {
        const targetPerson =
          people.find(
            (p) => p.id === profileTargetConv.personId || p.uid === profileTargetConv.personId,
          ) ?? null;
        const callEligibility = canStartDirectCall(
          profileTargetConv,
          callsAllowedFrom,
          blockedSet.has(profileTargetConv.personId),
        );
        return (
          <FriendProfileModal
            person={targetPerson}
            conversation={profileTargetConv}
            selfUid={selfUid}
            isLiveMode={isLiveMode}
            knownPosts={socialPosts}
            knownStatuses={socialStatuses}
            incomingRequests={incomingRequests}
            outgoingRequestUids={outgoingRequestUids}
            friendUids={friendUids}
            blockedIds={blockedIds}
            canCallVoice={callEligibility.allowed && !profileTargetConv.isRequest}
            canCallVideo={callEligibility.allowed && !profileTargetConv.isRequest}
            callDisabledReason={callEligibility.reason}
            onClose={() => setProfileTargetConv(null)}
            onMessage={() => {
              const targetId = profileTargetConv.id;
              setProfileTargetConv(null);
              onSelectConversation(targetId);
              window.setTimeout(() => replyInputRef.current?.focus(), 60);
            }}
            onRequestCall={(mode) => {
              const conv = profileTargetConv;
              setProfileTargetConv(null);
              onRequestDirectCall(conv, mode);
            }}
            onSendFriendRequest={onSendFriendRequest}
            onAcceptFriendRequest={onAcceptFriendRequest}
            onCancelFriendRequest={
              onCancelFriendRequest && selfUid
                ? (targetUid) => onCancelFriendRequest(getFriendRequestId(selfUid, targetUid))
                : undefined
            }
            onBlock={onBlockPersonById}
            onReport={onReportPersonById}
            onOpenSharedLink={onOpenSharedLink}
          />
        );
      })()}
      {cameraModalMode && activeConversation && (
        <RealtimeCameraModal
          initialMode={cameraModalMode}
          maxDurationSec={60}
          confirmLabel={cameraModalMode === 'video' ? 'Send video' : 'Use photo'}
          onCapture={handleChatCameraCapture}
          onClose={() => setCameraModalMode(null)}
        />
      )}
    </div>
  );
};

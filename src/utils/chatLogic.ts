import type { ChatMessage, Conversation, Person, UserProfile } from '../types';

export const CHAT_LIMITS = {
  TEXT_MAX: 1000,
  NAME_MAX: 28,
  INITIALS_MAX: 4,
  REGION_MAX: 64,
  LANGUAGE_MAX: 48,
  PHOTO_URL_MAX: 512,
  REACTION_MAX: 16,
  VOICE_DURATION_MAX: 16,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
} as const;

export const MESSAGE_REACTIONS = [
  { emoji: '😊', label: 'Happy' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '😢', label: 'Sad' },
  { emoji: '😭', label: 'Cry' },
  { emoji: '❤️', label: 'Love' },
  { emoji: '👍', label: 'Like' },
  { emoji: '😮', label: 'Wow' },
] as const;

export const MESSENGER_QUICK_REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '😆', label: 'Haha' },
  { emoji: '😮', label: 'Wow' },
  { emoji: '😢', label: 'Sad' },
  { emoji: '😡', label: 'Angry' },
  { emoji: '👍', label: 'Like' },
] as const;

export type CallLogMode = 'voice' | 'video';
export type CallLogStatus = 'missed' | 'declined' | 'ended';

export interface ParsedCallLogMessage {
  mode: CallLogMode;
  status: CallLogStatus;
  durationSec: number;
  endedAtMs: number;
}

const CALL_LOG_TOKEN_RE = /^\[\[call:(voice|video):(missed|declined|ended):(\d{1,7}):(\d{1,16})\]\]$/;
const QUOTED_REPLY_TOKEN_RE = /^\[\[q:([^\]\n]{1,32}):([^\]\n]{1,120})\]\]\s*/;

export function encodeCallLogMessage(params: {
  mode: CallLogMode;
  status: CallLogStatus;
  durationSec?: number;
  endedAtMs?: number;
}): string {
  const safeDuration =
    params.status === 'ended' && Number.isFinite(params.durationSec)
      ? Math.max(0, Math.min(86_400 * 7, Math.floor(params.durationSec || 0)))
      : 0;
  const safeEndedAt =
    Number.isFinite(params.endedAtMs) && (params.endedAtMs || 0) > 0
      ? Math.floor(params.endedAtMs || 0)
      : Date.now();
  return `[[call:${params.mode}:${params.status}:${safeDuration}:${safeEndedAt}]]`;
}

export function parseCallLogMessage(raw: string | undefined | null): ParsedCallLogMessage | null {
  if (!raw) return null;
  const match = raw.trim().match(CALL_LOG_TOKEN_RE);
  if (!match) return null;
  return {
    mode: match[1] === 'video' ? 'video' : 'voice',
    status: match[2] === 'ended' ? 'ended' : match[2] === 'declined' ? 'declined' : 'missed',
    durationSec: Number(match[3]) || 0,
    endedAtMs: Number(match[4]) || 0,
  };
}

export function formatCallLogDurationLabel(durationSec: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(durationSec) ? durationSec : 0));
  if (total === 0) return '';
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins} min ${secs} sec` : `${mins} min`;
  }
  return `${secs} sec`;
}

export function formatCallLogTitle(log: ParsedCallLogMessage): string {
  if (log.status === 'missed' || log.status === 'declined') {
    return log.mode === 'video' ? 'Missed video call' : 'Missed audio call';
  }
  return log.mode === 'video' ? 'Video call' : 'Audio call';
}

export function formatCallLogSummary(log: ParsedCallLogMessage): string {
  const title = formatCallLogTitle(log);
  if (log.status !== 'ended' || log.durationSec <= 0) {
    return title;
  }
  return `${title} · ${formatCallLogDurationLabel(log.durationSec)}`;
}

function sanitizeQuoteField(value: string, maxLen: number): string {
  return (value || '')
    .replace(/[\[\]:\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function encodeQuotedReplyMessage(
  replyToName: string,
  replySnippet: string,
  body: string,
): string {
  const safeName = sanitizeQuoteField(replyToName, 28) || 'Member';
  const safeSnippet = sanitizeQuoteField(replySnippet, 90) || 'Message';
  const cleanBody = (body || '').trim();
  const prefix = `[[q:${safeName}:${safeSnippet}]] `;
  const maxBodyLen = Math.max(0, CHAT_LIMITS.TEXT_MAX - prefix.length);
  return `${prefix}${cleanBody.slice(0, maxBodyLen)}`;
}

export function parseQuotedReplyMessage(raw: string | undefined | null): {
  quote: { name: string; snippet: string } | null;
  text: string;
} {
  const value = (raw || '').trim();
  const match = value.match(QUOTED_REPLY_TOKEN_RE);
  if (!match) {
    return { quote: null, text: value };
  }
  return {
    quote: {
      name: match[1].trim() || 'Member',
      snippet: match[2].trim() || 'Message',
    },
    text: value.slice(match[0].length).trim(),
  };
}

export function formatChatPreviewText(raw: string | undefined | null): string {
  const callLog = parseCallLogMessage(raw);
  if (callLog) return formatCallLogSummary(callLog);
  const quoted = parseQuotedReplyMessage(raw);
  if (quoted.quote) return quoted.text || quoted.quote.snippet;
  return (raw || '').trim();
}

export interface FirestoreDirectThreadDoc {
  id: string;
  uidA: string;
  uidB: string;
  participants: [string, string];
  status: 'active' | 'request';
  requestedByUid: string;
  uidAName: string;
  uidAInitials: string;
  uidAColor: string;
  uidAPhotoURL?: string;
  uidARegion: string;
  uidALanguage: string;
  uidBName: string;
  uidBInitials: string;
  uidBColor: string;
  uidBPhotoURL?: string;
  uidBRegion: string;
  uidBLanguage: string;
  lastMessageText: string;
  lastMessageSenderUid: string;
  lastMessageAtMs: number;
  unreadForA: number;
  unreadForB: number;
  lastReadAtAMs?: number;
  lastReadAtBMs?: number;
}

export interface FirestoreDirectMessageDoc {
  id: string;
  threadId: string;
  senderUid: string;
  targetUid: string;
  text: string;
  isVoiceNote: boolean;
  voiceDuration?: string;
  mediaType?: 'image' | 'video';
  mediaUrl?: string;
  isDeletedForEveryone?: boolean;
  deletedAtMs?: number;
  originalLanguage?: string;
  reaction?: string;
  editedAtMs?: number;
  deletedForUids?: string[];
  createdAtMs: number;
}

export function getDirectThreadId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function clampChatText(raw: string): string {
  return raw.trim().slice(0, CHAT_LIMITS.TEXT_MAX);
}

export function clampChatName(raw: string | undefined | null, fallback = 'Member'): string {
  const cleaned = (raw ?? '').trim();
  return (cleaned || fallback).slice(0, CHAT_LIMITS.NAME_MAX);
}

export function clampChatInitials(raw: string | undefined | null, name = 'ML'): string {
  const cleaned = (raw ?? '').trim();
  if (cleaned) return cleaned.slice(0, CHAT_LIMITS.INITIALS_MAX).toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'ML';
}

export function clampChatColor(raw: string | undefined | null, fallback = '#6C4CF1'): string {
  if (raw && CHAT_LIMITS.HEX_COLOR_PATTERN.test(raw)) return raw;
  return fallback;
}

export function formatChatTimestamp(createdAtMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return 'Now';
  const diffMs = Math.max(0, nowMs - createdAtMs);
  if (diffMs < 60_000) return 'Now';
  const date = new Date(createdAtMs);
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

export function computeRelativeActivityMinutes(lastMessageAtMs: number, nowMs = Date.now()): number {
  if (!Number.isFinite(lastMessageAtMs) || lastMessageAtMs <= 0) return 0;
  return Math.max(0, Math.floor((nowMs - lastMessageAtMs) / 60_000));
}

export function mapFirestoreMessagesToChatMessages(
  docs: FirestoreDirectMessageDoc[],
  selfUid: string,
  nowMs = Date.now(),
  peerLastReadAtMs = 0,
): ChatMessage[] {
  return [...docs]
    .filter((m) => !m.deletedForUids?.includes(selfUid))
    .sort((a, b) => {
      if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
      return a.id.localeCompare(b.id);
    })
    .map((m) => {
      const isSelf = m.senderUid === selfUid;
      const isDeletedForEveryone = Boolean(m.isDeletedForEveryone);
      const isSeen =
        isSelf &&
        Number.isFinite(peerLastReadAtMs) &&
        peerLastReadAtMs > 0 &&
        m.createdAtMs > 0 &&
        m.createdAtMs <= peerLastReadAtMs;
      return {
        id: m.id,
        sender: isSelf ? 'self' : 'other',
        text: m.text,
        originalLanguage: m.originalLanguage,
        timestamp: formatChatTimestamp(m.createdAtMs, nowMs),
        reaction: isDeletedForEveryone ? undefined : m.reaction || undefined,
        isVoiceNote: isDeletedForEveryone ? false : m.isVoiceNote,
        voiceDuration: isDeletedForEveryone ? undefined : m.voiceDuration,
        mediaType: isDeletedForEveryone ? undefined : m.mediaType,
        mediaUrl: isDeletedForEveryone ? undefined : m.mediaUrl || undefined,
        isDeletedForEveryone,
        isSeen,
        isEdited: isDeletedForEveryone ? false : Boolean(m.editedAtMs),
        deletedForUids: m.deletedForUids,
      };
    });
}

export function buildDraftConversationForPerson(
  person: Person,
  selfUid?: string,
): Conversation {
  const personUid = person.uid || person.id;
  const threadId = selfUid ? getDirectThreadId(selfUid, personUid) : `c-${person.id}`;
  return {
    id: threadId,
    personId: personUid,
    personName: person.name,
    personInitials: person.initials,
    avatarColor: person.avatarColor,
    personPhotoURL: person.photoURL,
    regionLabel: person.regionLabel,
    language: person.language.split('·')[0].trim(),
    isRequest: false,
    unreadCount: 0,
    lastActivityMinutes: 0,
    messages: [],
  };
}

export function mergeFirestoreThreadsIntoConversations(params: {
  threads: FirestoreDirectThreadDoc[];
  messagesByThreadId: Record<string, FirestoreDirectMessageDoc[]>;
  draftConversations: Conversation[];
  people: Person[];
  selfUid: string;
  blockedIds: string[];
  nowMs?: number;
}): Conversation[] {
  const {
    threads,
    messagesByThreadId,
    draftConversations,
    people,
    selfUid,
    blockedIds,
    nowMs = Date.now(),
  } = params;

  const blockedSet = new Set(blockedIds);
  const peopleByUid = new Map<string, Person>();
  for (const p of people) {
    const key = p.uid || p.id;
    peopleByUid.set(key, p);
  }

  const conversationsById = new Map<string, Conversation>();

  for (const thread of threads) {
    const isSelfA = thread.uidA === selfUid;
    const peerUid = isSelfA ? thread.uidB : thread.uidA;
    if (blockedSet.has(peerUid)) continue;

    const matchedPerson = peopleByUid.get(peerUid);
    const peerName =
      matchedPerson?.name || (isSelfA ? thread.uidBName : thread.uidAName) || 'Member';
    const peerInitials =
      matchedPerson?.initials ||
      (isSelfA ? thread.uidBInitials : thread.uidAInitials) ||
      'ML';
    const peerColor =
      matchedPerson?.avatarColor ||
      (isSelfA ? thread.uidBColor : thread.uidAColor) ||
      '#6C4CF1';
    const peerPhotoURL =
      matchedPerson?.photoURL || (isSelfA ? thread.uidBPhotoURL : thread.uidAPhotoURL);
    const peerRegion =
      matchedPerson?.regionLabel ||
      (isSelfA ? thread.uidBRegion : thread.uidARegion) ||
      'Worldwide';
    const peerLanguage =
      (matchedPerson?.language?.split('·')[0].trim()) ||
      (isSelfA ? thread.uidBLanguage : thread.uidALanguage) ||
      'English';

    const peerLastReadAtMs = isSelfA
      ? (thread.lastReadAtBMs ?? 0)
      : (thread.lastReadAtAMs ?? 0);

    const rawMessages = messagesByThreadId[thread.id];
    const mappedMessages = rawMessages
      ? mapFirestoreMessagesToChatMessages(rawMessages, selfUid, nowMs, peerLastReadAtMs)
      : [];

    const isIncomingRequest =
      thread.status === 'request' && thread.requestedByUid !== selfUid;
    const awaitingRequestAccept =
      thread.status === 'request' && thread.requestedByUid === selfUid;
    const unreadCount = Math.max(
      0,
      isSelfA ? thread.unreadForA ?? 0 : thread.unreadForB ?? 0,
    );

    conversationsById.set(thread.id, {
      id: thread.id,
      personId: peerUid,
      personName: peerName,
      personInitials: peerInitials,
      avatarColor: peerColor,
      personPhotoURL: peerPhotoURL,
      regionLabel: peerRegion,
      language: peerLanguage,
      isRequest: isIncomingRequest,
      awaitingRequestAccept,
      requestNote: isIncomingRequest ? formatChatPreviewText(thread.lastMessageText) : undefined,
      lastMessagePreview: formatChatPreviewText(thread.lastMessageText),
      unreadCount,
      lastActivityMinutes: computeRelativeActivityMinutes(thread.lastMessageAtMs, nowMs),
      peerLastReadAtMs,
      messages: mappedMessages,
    });
  }

  for (const draft of draftConversations) {
    if (blockedSet.has(draft.personId)) continue;
    if (!conversationsById.has(draft.id)) {
      conversationsById.set(draft.id, draft);
    }
  }

  return Array.from(conversationsById.values()).sort(
    (a, b) => a.lastActivityMinutes - b.lastActivityMinutes,
  );
}

export function buildParticipantMetadataForThread(params: {
  selfUid: string;
  selfProfile: UserProfile;
  peer: {
    uid: string;
    name: string;
    initials?: string;
    avatarColor?: string;
    photoURL?: string;
    regionLabel?: string;
    language?: string;
  };
}) {
  const { selfUid, selfProfile, peer } = params;
  const selfIsA = selfUid < peer.uid;
  const uidA = selfIsA ? selfUid : peer.uid;
  const uidB = selfIsA ? peer.uid : selfUid;

  const selfName = clampChatName(selfProfile.displayName, 'Member');
  const selfInitials = clampChatInitials(selfProfile.avatarInitials, selfName);
  const selfColor = clampChatColor(selfProfile.avatarColor, '#6C4CF1');
  const selfRegion = (selfProfile.country || 'Worldwide').trim().slice(0, CHAT_LIMITS.REGION_MAX) || 'Worldwide';
  const selfLanguage = (selfProfile.language || 'English').trim().slice(0, CHAT_LIMITS.LANGUAGE_MAX) || 'English';

  const peerName = clampChatName(peer.name, 'Member');
  const peerInitials = clampChatInitials(peer.initials, peerName);
  const peerColor = clampChatColor(peer.avatarColor, '#22C7B8');
  const peerRegion = (peer.regionLabel || 'Worldwide').trim().slice(0, CHAT_LIMITS.REGION_MAX) || 'Worldwide';
  const peerLanguage = (peer.language?.split('·')[0].trim() || 'English').slice(0, CHAT_LIMITS.LANGUAGE_MAX) || 'English';

  const result: {
    threadId: string;
    uidA: string;
    uidB: string;
    participants: [string, string];
    uidAName: string;
    uidAInitials: string;
    uidAColor: string;
    uidAPhotoURL?: string;
    uidARegion: string;
    uidALanguage: string;
    uidBName: string;
    uidBInitials: string;
    uidBColor: string;
    uidBPhotoURL?: string;
    uidBRegion: string;
    uidBLanguage: string;
  } = {
    threadId: `${uidA}_${uidB}`,
    uidA,
    uidB,
    participants: [uidA, uidB],
    uidAName: selfIsA ? selfName : peerName,
    uidAInitials: selfIsA ? selfInitials : peerInitials,
    uidAColor: selfIsA ? selfColor : peerColor,
    uidARegion: selfIsA ? selfRegion : peerRegion,
    uidALanguage: selfIsA ? selfLanguage : peerLanguage,
    uidBName: selfIsA ? peerName : selfName,
    uidBInitials: selfIsA ? peerInitials : selfInitials,
    uidBColor: selfIsA ? peerColor : selfColor,
    uidBRegion: selfIsA ? peerRegion : selfRegion,
    uidBLanguage: selfIsA ? peerLanguage : selfLanguage,
  };

  const aPhoto = selfIsA ? selfProfile.photoURL : peer.photoURL;
  const bPhoto = selfIsA ? peer.photoURL : selfProfile.photoURL;
  if (aPhoto) result.uidAPhotoURL = aPhoto.slice(0, CHAT_LIMITS.PHOTO_URL_MAX);
  if (bPhoto) result.uidBPhotoURL = bPhoto.slice(0, CHAT_LIMITS.PHOTO_URL_MAX);

  return result;
}

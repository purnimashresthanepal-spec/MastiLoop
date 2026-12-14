import type { Conversation, PrivacyLevel } from '../types';

export interface CallParticipant {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
  isHost: boolean;
}

export interface CallEligibilityResult {
  allowed: boolean;
  reason?: string;
}

export function canStartDirectCall(
  conversation: Pick<Conversation, 'isRequest' | 'personName'>,
  callsAllowedFrom: PrivacyLevel,
  isBlocked: boolean,
): CallEligibilityResult {
  if (isBlocked) {
    return {
      allowed: false,
      reason: `Unblock ${conversation.personName} before starting a call.`,
    };
  }

  if (conversation.isRequest) {
    return {
      allowed: false,
      reason: `Accept ${conversation.personName}’s message request before starting a voice or video call.`,
    };
  }

  if (callsAllowedFrom === 'nobody') {
    return {
      allowed: false,
      reason: 'Calls are currently turned off in your Privacy settings.',
    };
  }

  return { allowed: true };
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function mapMediaErrorMessage(errorName: string, mode: 'voice' | 'video'): string {
  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return `Browser permission for ${mode === 'video' ? 'camera or microphone' : 'microphone'} was declined. You can stay in listen-only mode or allow access in your browser bar.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `No ${mode === 'video' ? 'camera or microphone' : 'microphone'} was detected on this device. Joined in listen-only mode.`;
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone or camera is currently in use by another app. Joined in listen-only mode.';
    default:
      return 'Could not access audio/video right now. Joined in listen-only mode so you stay connected.';
  }
}

export function upsertCallParticipant(
  list: CallParticipant[],
  incoming: CallParticipant,
): CallParticipant[] {
  const idx = list.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return [...list, incoming];
  }
  return list.map((item) => (item.id === incoming.id ? incoming : item));
}

export function removeCallParticipant(
  list: CallParticipant[],
  participantId: string,
): CallParticipant[] {
  return list.filter((item) => item.id !== participantId);
}

export function updateParticipantMedia(
  list: CallParticipant[],
  participantId: string,
  patch: Partial<Pick<CallParticipant, 'audioEnabled' | 'videoEnabled' | 'handRaised'>>,
): CallParticipant[] {
  return list.map((item) =>
    item.id === participantId ? { ...item, ...patch } : item,
  );
}

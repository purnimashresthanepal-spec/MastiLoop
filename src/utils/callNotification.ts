export type CallNotificationAction = 'answer' | 'decline' | 'open';

export interface IncomingCallNotificationPayload {
  callId?: string;
  channelId?: string;
  mode: 'voice' | 'video';
  callerName: string;
  callerPhotoURL?: string;
}

export interface IncomingCallActionMessage {
  action: CallNotificationAction;
  callId: string | null;
  channelId: string | null;
}

export interface MessageNotificationPayload {
  conversationId: string;
  senderName: string;
  senderPhotoURL?: string;
  text?: string;
  isVoiceNote?: boolean;
  mediaType?: 'image' | 'video';
}

const CALL_ALERTS_PREF_KEY = 'mastiloop_call_alerts_v1';
const MESSAGE_ALERTS_PREF_KEY = 'mastiloop_message_alerts_v1';

let cachedCallAlertsEnabled: boolean | null = null;
let cachedMessageAlertsEnabled: boolean | null = null;
let titleFlashTimer: number | null = null;
let originalDocumentTitle: string | null = null;
let activeWakeLock: { release?: () => Promise<void> } | null = null;
let lastUnreadMessagesCount = 0;
let hasActiveIncomingCall = false;

export function isCallAlertsEnabled(): boolean {
  if (cachedCallAlertsEnabled !== null) return cachedCallAlertsEnabled;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CALL_ALERTS_PREF_KEY);
    cachedCallAlertsEnabled = raw === null ? true : raw !== 'false';
  } catch {
    cachedCallAlertsEnabled = true;
  }
  return cachedCallAlertsEnabled;
}

export function setCallAlertsEnabled(enabled: boolean): void {
  cachedCallAlertsEnabled = enabled;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALL_ALERTS_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function isMessageAlertsEnabled(): boolean {
  if (cachedMessageAlertsEnabled !== null) return cachedMessageAlertsEnabled;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(MESSAGE_ALERTS_PREF_KEY);
    cachedMessageAlertsEnabled = raw === null ? true : raw !== 'false';
  } catch {
    cachedMessageAlertsEnabled = true;
  }
  return cachedMessageAlertsEnabled;
}

export function setMessageAlertsEnabled(enabled: boolean): void {
  cachedMessageAlertsEnabled = enabled;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MESSAGE_ALERTS_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function formatMessageNotificationBody(
  text?: string,
  options?: { isVoiceNote?: boolean; mediaType?: 'image' | 'video' },
): string {
  const cleaned = typeof text === 'string' ? text.trim() : '';
  if (cleaned) {
    return cleaned.length > 140 ? `${cleaned.slice(0, 137)}…` : cleaned;
  }
  if (options?.isVoiceNote) return '🎤 Sent a voice message';
  if (options?.mediaType === 'video') return '🎥 Sent a video';
  if (options?.mediaType === 'image') return '📷 Sent a photo';
  return 'Sent you a message on MastiLoop';
}

export function isCallNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof Notification !== 'undefined';
}

export function getCallNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isCallNotificationSupported()) return 'unsupported';
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestCallNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isCallNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return getCallNotificationPermission();
  }
}

export function formatIncomingCallBannerTitle(callerName: string, mode: 'voice' | 'video'): string {
  const safeName = callerName.trim() || 'Someone';
  return `📞 ${safeName} (${mode} call)…`;
}

export function startIncomingCallTitleFlash(callerName: string, mode: 'voice' | 'video'): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  stopIncomingCallTitleFlash();
  originalDocumentTitle = document.title;
  const alertTitle = formatIncomingCallBannerTitle(callerName, mode);
  let showingAlert = true;
  document.title = alertTitle;
  titleFlashTimer = window.setInterval(() => {
    showingAlert = !showingAlert;
    document.title = showingAlert ? alertTitle : originalDocumentTitle || 'MastiLoop';
  }, 1100);
}

export function stopIncomingCallTitleFlash(): void {
  if (typeof window !== 'undefined' && titleFlashTimer !== null) {
    window.clearInterval(titleFlashTimer);
    titleFlashTimer = null;
  }
  if (typeof document !== 'undefined' && originalDocumentTitle !== null) {
    document.title = originalDocumentTitle;
    originalDocumentTitle = null;
  }
}

function syncAppBadge(): void {
  if (typeof navigator === 'undefined') return;
  const total = hasActiveIncomingCall
    ? Math.max(1, lastUnreadMessagesCount + 1)
    : lastUnreadMessagesCount;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (total > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(total).catch(() => {});
    } else if (total <= 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Badge API unsupported
  }
}

export function setAppUnreadMessageBadge(unreadCount: number): void {
  lastUnreadMessagesCount = Number.isFinite(unreadCount) && unreadCount > 0
    ? Math.floor(unreadCount)
    : 0;
  syncAppBadge();
}

function setAppCallBadge(count: number): void {
  hasActiveIncomingCall = count > 0;
  syncAppBadge();
}

export async function requestCallWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
  };
  if (!nav.wakeLock || activeWakeLock) return;
  try {
    activeWakeLock = await nav.wakeLock.request('screen');
  } catch {
    activeWakeLock = null;
  }
}

export async function releaseCallWakeLock(): Promise<void> {
  const lock = activeWakeLock;
  activeWakeLock = null;
  if (lock?.release) {
    try {
      await lock.release();
    } catch {
      // Ignore release errors
    }
  }
}

export async function showIncomingCallNotification(
  payload: IncomingCallNotificationPayload,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  startIncomingCallTitleFlash(payload.callerName, payload.mode);
  setAppCallBadge(1);
  void requestCallWakeLock();

  if (!isCallAlertsEnabled()) return false;
  if (!isCallNotificationSupported() || Notification.permission !== 'granted') return false;

  // Prefer Service Worker notification so Android/Desktop shows Answer/Decline action buttons
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration?.active) {
        registration.active.postMessage({
          type: 'SHOW_INCOMING_CALL',
          payload,
        });
        return true;
      }
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(`${payload.callerName} is calling…`, {
          body: `Incoming ${payload.mode} call on MastiLoop`,
          icon: payload.callerPhotoURL || '/pwa-192x192.png',
          badge: '/favicon-32x32.png',
          tag: 'mastiloop-incoming-call',
          requireInteraction: true,
        });
        return true;
      }
    } catch {
      // Fall through to standard Notification API
    }
  }

  try {
    const n = new Notification(`${payload.callerName} is calling…`, {
      body: `Incoming ${payload.mode} call on MastiLoop`,
      icon: payload.callerPhotoURL || '/pwa-192x192.png',
      tag: 'mastiloop-incoming-call',
      requireInteraction: true,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function closeIncomingCallNotification(): void {
  stopIncomingCallTitleFlash();
  setAppCallBadge(0);
  void releaseCallWakeLock();
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({ type: 'CLOSE_INCOMING_CALL' });
  } catch {
    // Ignore
  }
  void navigator.serviceWorker.ready
    .then((registration) => {
      registration.active?.postMessage({ type: 'CLOSE_INCOMING_CALL' });
    })
    .catch(() => {});
}

export async function showMessageNotification(
  payload: MessageNotificationPayload,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!isMessageAlertsEnabled()) return false;
  if (!isCallNotificationSupported() || Notification.permission !== 'granted') return false;

  const senderName = payload.senderName.trim() || 'New message';
  const body = formatMessageNotificationBody(payload.text, {
    isVoiceNote: payload.isVoiceNote,
    mediaType: payload.mediaType,
  });
  const tag = `mastiloop-msg-${payload.conversationId || 'general'}`;

  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration?.active) {
        registration.active.postMessage({
          type: 'SHOW_MESSAGE_NOTIFICATION',
          payload: {
            conversationId: payload.conversationId,
            senderName,
            senderPhotoURL: payload.senderPhotoURL,
            body,
            isVoiceNote: payload.isVoiceNote,
            mediaType: payload.mediaType,
          },
        });
        return true;
      }
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(senderName, {
          body,
          icon: payload.senderPhotoURL || '/pwa-192x192.png',
          badge: '/favicon-32x32.png',
          tag,
          data: { kind: 'message', conversationId: payload.conversationId },
        });
        return true;
      }
    } catch {
      // Fall through to standard Notification API
    }
  }

  try {
    const n = new Notification(senderName, {
      body,
      icon: payload.senderPhotoURL || '/pwa-192x192.png',
      tag,
    });
    n.onclick = () => {
      window.focus();
      n.close();
      window.dispatchEvent(
        new CustomEvent('mastiloop:open-conversation', {
          detail: { conversationId: payload.conversationId },
        }),
      );
    };
    return true;
  } catch {
    return false;
  }
}

export function closeMessageNotifications(conversationId?: string): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const message = { type: 'CLOSE_MESSAGE_NOTIFICATIONS', conversationId };
  try {
    navigator.serviceWorker.controller?.postMessage(message);
  } catch {
    // Ignore
  }
  void navigator.serviceWorker.ready
    .then((registration) => {
      registration.active?.postMessage(message);
    })
    .catch(() => {});
}

export function subscribeToSwCallActions(
  onAction: (msg: IncomingCallActionMessage) => void,
): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  const handler = (event: MessageEvent) => {
    const data = event.data as
      | {
          type?: string;
          action?: string;
          callId?: string | null;
          channelId?: string | null;
        }
      | undefined;
    if (!data || data.type !== 'INCOMING_CALL_ACTION') return;
    const action: CallNotificationAction =
      data.action === 'answer' || data.action === 'decline' ? data.action : 'open';
    onAction({
      action,
      callId: data.callId ?? null,
      channelId: data.channelId ?? null,
    });
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => {
    navigator.serviceWorker.removeEventListener('message', handler);
  };
}

export function subscribeToSwMessageOpen(
  onOpen: (conversationId: string | null) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const swHandler = (event: MessageEvent) => {
    const data = event.data as
      | { type?: string; conversationId?: string | null }
      | undefined;
    if (!data || data.type !== 'NOTIFICATION_OPEN_CONVERSATION') return;
    onOpen(typeof data.conversationId === 'string' && data.conversationId ? data.conversationId : null);
  };
  const localHandler = (event: Event) => {
    const custom = event as CustomEvent<{ conversationId?: string | null }>;
    const id = custom.detail?.conversationId;
    onOpen(typeof id === 'string' && id ? id : null);
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }
  window.addEventListener('mastiloop:open-conversation', localHandler);
  return () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
    window.removeEventListener('mastiloop:open-conversation', localHandler);
  };
}

export function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

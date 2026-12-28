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

const NOTIFICATION_ICON_URL = '/notification-icon-192x192.png';
const NOTIFICATION_BADGE_URL = '/notification-badge-96x96.png';
const INCOMING_CALL_TAG = 'mastiloop-incoming-call';
const INCOMING_CALL_TAG_PREFIX = 'mastiloop-call-';
const MESSAGE_TAG_PREFIX = 'mastiloop-msg-';
const CALL_VIBRATE_PATTERN = [900, 350, 900, 350, 900, 350, 900];
const MESSAGE_VIBRATE_PATTERN = [180, 90, 180];

function getIncomingCallTag(callId?: string | null): string {
  return callId ? `${INCOMING_CALL_TAG_PREFIX}${callId}` : INCOMING_CALL_TAG;
}

function isIncomingCallTag(tag?: string | null): boolean {
  return tag === INCOMING_CALL_TAG || (typeof tag === 'string' && tag.startsWith(INCOMING_CALL_TAG_PREFIX));
}

function sanitizeNotificationIconUrl(rawUrl?: string): string {
  if (typeof rawUrl !== 'string') return NOTIFICATION_ICON_URL;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return NOTIFICATION_ICON_URL;
  if (trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return NOTIFICATION_ICON_URL;
}

async function getReadySwRegistration(
  timeoutMs = 2500,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing?.active) return existing;
    const readyPromise = navigator.serviceWorker.ready;
    const timerPromise = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([readyPromise, timerPromise]);
  } catch {
    return null;
  }
}

async function showSwNotificationWithFallback(
  registration: ServiceWorkerRegistration,
  title: string,
  fullOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  },
  fallbackOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  },
): Promise<boolean> {
  try {
    await registration.showNotification(title, fullOptions as NotificationOptions);
    return true;
  } catch {
    try {
      await registration.showNotification(title, fallbackOptions);
      return true;
    } catch {
      try {
        await registration.showNotification(title, {
          body: fallbackOptions.body,
          icon: NOTIFICATION_ICON_URL,
          badge: NOTIFICATION_BADGE_URL,
          tag: fallbackOptions.tag,
          data: fallbackOptions.data,
        });
        return true;
      } catch {
        return false;
      }
    }
  }
}

let incomingCallNotifGen = 0;

export async function showIncomingCallNotification(
  payload: IncomingCallNotificationPayload,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const gen = ++incomingCallNotifGen;
  startIncomingCallTitleFlash(payload.callerName, payload.mode);
  setAppCallBadge(1);
  void requestCallWakeLock();

  if (!isCallAlertsEnabled()) return false;
  if (!isCallNotificationSupported() || Notification.permission !== 'granted') return false;

  const callerName = payload.callerName.trim() || 'Someone';
  const mode = payload.mode === 'video' ? 'video' : 'voice';
  const title = callerName;
  const body = `Incoming ${mode} call`;
  const icon = sanitizeNotificationIconUrl(payload.callerPhotoURL);
  const data = {
    kind: 'call',
    callId: payload.callId || null,
    channelId: payload.channelId || null,
    mode,
    callerName,
    url: '/',
  };

  const isRoomInvite = Boolean(payload.channelId && payload.channelId.startsWith('room:'));
  const callTag = getIncomingCallTag(payload.callId);
  const actions = [
    { action: 'decline', title: 'Decline' },
    { action: 'answer', title: isRoomInvite ? 'Join' : 'Answer' },
  ];
  const callBody = isRoomInvite
    ? `Room ${mode} call invite — tap to join`
    : body;

  // Call registration.showNotification directly so Android/Desktop shows Decline/Answer
  // actions and we observe actual success/failure instead of fire-and-forget postMessage.
  const registration = await getReadySwRegistration();
  if (gen !== incomingCallNotifGen) return false;
  if (registration && typeof registration.showNotification === 'function') {
    const shown = await showSwNotificationWithFallback(
      registration,
      title,
      {
        body: callBody,
        icon,
        badge: NOTIFICATION_BADGE_URL,
        tag: callTag,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: CALL_VIBRATE_PATTERN,
        data,
        actions,
      },
      {
        body: callBody,
        icon,
        badge: NOTIFICATION_BADGE_URL,
        tag: callTag,
        renotify: true,
        requireInteraction: true,
        silent: false,
        data,
        actions,
      },
    );
    if (gen !== incomingCallNotifGen) {
      if (shown) closeIncomingCallNotification();
      return false;
    }
    if (shown) return true;
  }

  try {
    if (gen !== incomingCallNotifGen) return false;
    const n = new Notification(title, {
      body: callBody,
      icon,
      badge: NOTIFICATION_BADGE_URL,
      tag: callTag,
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
  incomingCallNotifGen += 1;
  stopIncomingCallTitleFlash();
  setAppCallBadge(0);
  void releaseCallWakeLock();
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  void getReadySwRegistration(1500).then((registration) => {
    if (!registration) return;
    if (typeof registration.getNotifications === 'function') {
      void registration
        .getNotifications()
        .then((list) =>
          list.forEach((n) => {
            if (isIncomingCallTag(n.tag) || (n.data && n.data.kind === 'call')) {
              n.close();
            }
          }),
        )
        .catch(() => {});
    } else {
      registration.active?.postMessage({ type: 'CLOSE_INCOMING_CALL' });
    }
  });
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
  const tag = `${MESSAGE_TAG_PREFIX}${payload.conversationId || 'general'}`;
  const icon = sanitizeNotificationIconUrl(payload.senderPhotoURL);
  const data = {
    kind: 'message',
    conversationId: payload.conversationId || null,
    senderName,
    url: payload.conversationId
      ? `/?conversationId=${encodeURIComponent(payload.conversationId)}`
      : '/?tab=inbox',
  };

  const registration = await getReadySwRegistration();
  if (registration && typeof registration.showNotification === 'function') {
    const shown = await showSwNotificationWithFallback(
      registration,
      senderName,
      {
        body,
        icon,
        badge: NOTIFICATION_BADGE_URL,
        tag,
        renotify: true,
        silent: false,
        vibrate: MESSAGE_VIBRATE_PATTERN,
        data,
        actions: [{ action: 'open', title: 'Reply' }],
      },
      {
        body,
        icon,
        badge: NOTIFICATION_BADGE_URL,
        tag,
        data,
      },
    );
    if (shown) return true;
  }

  try {
    const n = new Notification(senderName, {
      body,
      icon,
      badge: NOTIFICATION_BADGE_URL,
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
  const tag =
    typeof conversationId === 'string' && conversationId.trim()
      ? `${MESSAGE_TAG_PREFIX}${conversationId.trim()}`
      : undefined;
  void getReadySwRegistration(1500).then((registration) => {
    if (!registration) return;
    if (typeof registration.getNotifications === 'function') {
      void registration
        .getNotifications(tag ? { tag } : undefined)
        .then((list) => {
          list.forEach((n) => {
            if (tag || (n.tag && n.tag.startsWith(MESSAGE_TAG_PREFIX))) {
              n.close();
            }
          });
        })
        .catch(() => {});
    } else {
      registration.active?.postMessage({ type: 'CLOSE_MESSAGE_NOTIFICATIONS', conversationId });
    }
  });
}

export function subscribeToSwCallActions(
  onAction: (msg: IncomingCallActionMessage) => void,
): () => void {
  if (typeof window === 'undefined') {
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
  const nativeHandler = (event: Event) => {
    const detail = (
      event as CustomEvent<{
        action?: string;
        callId?: string | null;
        channelId?: string | null;
      }>
    ).detail;
    if (!detail) return;
    const action: CallNotificationAction =
      detail.action === 'answer' || detail.action === 'decline' ? detail.action : 'open';
    onAction({
      action,
      callId: detail.callId ? detail.callId : null,
      channelId: detail.channelId ? detail.channelId : null,
    });
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handler);
  }
  window.addEventListener('mastiloop:native-call-action', nativeHandler);
  return () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handler);
    }
    window.removeEventListener('mastiloop:native-call-action', nativeHandler);
  };
}

export interface IncomingCallPushMessage {
  type: 'incoming' | 'cancelled';
  callId: string | null;
  mode?: 'voice' | 'video';
}

export function subscribeToSwIncomingCallPush(
  onEvent: (msg: IncomingCallPushMessage) => void,
): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  const handler = (event: MessageEvent) => {
    const data = event.data as
      | {
          type?: string;
          callId?: string | null;
          payload?: { callId?: string | null; mode?: string };
        }
      | undefined;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'INCOMING_CALL_PUSH') {
      onEvent({
        type: 'incoming',
        callId: data.payload?.callId ?? null,
        mode: data.payload?.mode === 'video' ? 'video' : 'voice',
      });
      return;
    }
    if (data.type === 'INCOMING_CALL_CANCELLED') {
      onEvent({
        type: 'cancelled',
        callId: data.callId ?? null,
      });
    }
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

export function subscribeToSwUrlOpen(
  onOpenUrl: (url: string) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const swHandler = (event: MessageEvent) => {
    const data = event.data as { type?: string; url?: string } | undefined;
    if (!data || data.type !== 'NOTIFICATION_OPEN_URL') return;
    if (typeof data.url === 'string' && data.url.startsWith('/')) {
      onOpenUrl(data.url);
    }
  };
  const nativeHandler = (event: Event) => {
    const detail = (event as CustomEvent<{ url?: string }>).detail;
    if (typeof detail?.url === 'string' && detail.url.startsWith('/')) {
      onOpenUrl(detail.url);
    }
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }
  window.addEventListener('mastiloop:native-open-url', nativeHandler);
  return () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
    window.removeEventListener('mastiloop:native-open-url', nativeHandler);
  };
}

export function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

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

const CALL_ALERTS_PREF_KEY = 'mastiloop_call_alerts_v1';

let cachedCallAlertsEnabled: boolean | null = null;
let titleFlashTimer: number | null = null;
let originalDocumentTitle: string | null = null;
let activeWakeLock: { release?: () => Promise<void> } | null = null;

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

function setAppCallBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Badge API unsupported
  }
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

export function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

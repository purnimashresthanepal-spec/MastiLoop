import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export interface PushServerConfig {
  configured: boolean;
  publicKey: string | null;
}

export interface WebPushSyncResult {
  ok: boolean;
  reason?: 'unsupported' | 'permission-denied' | 'not-configured' | 'signed-out' | 'error';
  subscriptionId?: string;
}

export type ServerPushPayload =
  | {
      type: 'incoming-call';
      callId: string;
      channelId?: string;
      mode: 'voice' | 'video';
      callerName: string;
      callerPhotoURL?: string;
    }
  | {
      type: 'chat-message';
      conversationId: string;
      senderName: string;
      senderPhotoURL?: string;
      text: string;
      isVoiceNote?: boolean;
      mediaType?: 'image' | 'video';
    };

let cachedServerConfig: PushServerConfig | null = null;
let cachedConfigFetchedAt = 0;
const CONFIG_TTL_MS = 60_000;

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  );
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function fallbackHashId(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `sub_${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}

async function computeSubscriptionId(endpoint: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const encoded = new TextEncoder().encode(endpoint);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const bytes = Array.from(new Uint8Array(digest));
      return `sub_${bytes
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')}`;
    }
  } catch {
    // Fall back to deterministic non-crypto hash
  }
  return fallbackHashId(endpoint);
}

export async function fetchPushServerConfig(forceRefresh = false): Promise<PushServerConfig> {
  if (
    !forceRefresh &&
    cachedServerConfig &&
    Date.now() - cachedConfigFetchedAt < CONFIG_TTL_MS
  ) {
    return cachedServerConfig;
  }
  try {
    const res = await fetch('/api/push', { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      return { configured: false, publicKey: null };
    }
    const data = (await res.json()) as { configured?: unknown; publicKey?: unknown };
    const configured = data.configured === true && typeof data.publicKey === 'string' && data.publicKey.length > 0;
    cachedServerConfig = {
      configured,
      publicKey: configured ? (data.publicKey as string) : null,
    };
    cachedConfigFetchedAt = Date.now();
    return cachedServerConfig;
  } catch {
    return { configured: false, publicKey: null };
  }
}

function applicationServerKeysMatch(
  existingKey: ArrayBuffer | null | undefined,
  expectedKey: Uint8Array<ArrayBuffer>,
): boolean {
  if (!existingKey) return true;
  const existingBytes = new Uint8Array(existingKey);
  if (existingBytes.length !== expectedKey.length) return false;
  for (let i = 0; i < existingBytes.length; i += 1) {
    if (existingBytes[i] !== expectedKey[i]) return false;
  }
  return true;
}

async function ensureServiceWorkerReady(
  timeoutMs = 5000,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    let existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      existing = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
    if (existing?.active) return existing;
    const readyPromise = navigator.serviceWorker.ready;
    const timerPromise = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    return (await Promise.race([readyPromise, timerPromise])) || existing || null;
  } catch {
    return null;
  }
}

export async function subscribeDeviceToWebPush(uid: string): Promise<WebPushSyncResult> {
  if (!uid) return { ok: false, reason: 'signed-out' };
  if (!isWebPushSupported()) return { ok: false, reason: 'unsupported' };
  if (Notification.permission !== 'granted') return { ok: false, reason: 'permission-denied' };

  const cfg = await fetchPushServerConfig(true);
  if (!cfg.configured || !cfg.publicKey) {
    return { ok: false, reason: 'not-configured' };
  }

  try {
    const registration = await ensureServiceWorkerReady();
    if (!registration) {
      return { ok: false, reason: 'error' };
    }
    const expectedKey = urlBase64ToUint8Array(cfg.publicKey);
    let subscription = await registration.pushManager.getSubscription();
    if (
      subscription &&
      !applicationServerKeysMatch(subscription.options?.applicationServerKey, expectedKey)
    ) {
      const staleEndpoint = subscription.endpoint;
      await subscription.unsubscribe().catch(() => {});
      if (staleEndpoint) {
        const staleId = await computeSubscriptionId(staleEndpoint);
        await deleteDoc(doc(db, 'users', uid, 'pushSubscriptions', staleId)).catch(() => {});
      }
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKey,
      });
    }

    const json = subscription.toJSON();
    const endpoint = typeof json.endpoint === 'string' ? json.endpoint.trim() : '';
    const p256dh = typeof json.keys?.p256dh === 'string' ? json.keys.p256dh.trim() : '';
    const authKey = typeof json.keys?.auth === 'string' ? json.keys.auth.trim() : '';
    if (!endpoint.startsWith('https://') || !p256dh || !authKey) {
      return { ok: false, reason: 'error' };
    }

    const subId = await computeSubscriptionId(endpoint);
    const userAgent = (navigator.userAgent || 'Browser').slice(0, 180);
    const subRef = doc(db, 'users', uid, 'pushSubscriptions', subId);

    const existingSnap = await getDoc(subRef);
    if (existingSnap.exists()) {
      await updateDoc(subRef, {
        endpoint,
        p256dh,
        auth: authKey,
        userAgent,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(subRef, {
        id: subId,
        ownerUid: uid,
        endpoint,
        p256dh,
        auth: authKey,
        userAgent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return { ok: true, subscriptionId: subId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/pushSubscriptions`);
    return { ok: false, reason: 'error' };
  }
}

export async function isCurrentDevicePushSubscribed(
  expectedPublicKey?: string | null,
): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  try {
    const registration = await ensureServiceWorkerReady(2500);
    if (!registration) return false;
    const sub = await registration.pushManager.getSubscription();
    if (!sub) return false;
    if (expectedPublicKey) {
      const expectedKey = urlBase64ToUint8Array(expectedPublicKey);
      return applicationServerKeysMatch(sub.options?.applicationServerKey, expectedKey);
    }
    return true;
  } catch {
    return false;
  }
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const registration = await ensureServiceWorkerReady(2500);
    if (!registration) return;
    const sub = await registration.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});
    if (uid && endpoint) {
      const subId = await computeSubscriptionId(endpoint);
      await deleteDoc(doc(db, 'users', uid, 'pushSubscriptions', subId)).catch(() => {});
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function sendSelfTestWebPush(
  uid: string,
): Promise<{ ok: boolean; sent: number; error?: string }> {
  if (!uid || typeof window === 'undefined') {
    return { ok: false, sent: 0, error: 'Sign in first to test closed-app push.' };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== uid) {
    return { ok: false, sent: 0, error: 'Verify your account email first.' };
  }
  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        targetUid: uid,
        payload: {
          type: 'self-test',
          title: 'MastiLoop',
          body: 'Closed-app & mobile push notification is working!',
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      sent?: number;
      failed?: number;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, sent: 0, error: data.error || `Push server error (HTTP ${res.status}).` };
    }
    const sent = typeof data.sent === 'number' ? data.sent : 0;
    const failed = typeof data.failed === 'number' ? data.failed : 0;
    return {
      ok: sent > 0,
      sent,
      ...(sent === 0
        ? {
            error:
              failed > 0
                ? data.error || 'Push service rejected this device subscription.'
                : 'No active push subscription found for this device. Tap Turn off then Turn on.',
          }
        : {}),
    };
  } catch {
    return { ok: false, sent: 0, error: 'Network error sending test push.' };
  }
}

export async function sendServerWebPush(
  targetUid: string,
  payload: ServerPushPayload,
): Promise<void> {
  if (!targetUid || typeof window === 'undefined') return;
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid === targetUid) return;

  try {
    const cfg = await fetchPushServerConfig();
    if (!cfg.configured) return;
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ targetUid, payload }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      sent?: number;
      failed?: number;
      error?: string;
    };
    if (!res.ok) {
      console.warn('[MastiLoop Push] Request failed:', res.status, data.error || '');
      return;
    }
    if ((data.sent ?? 0) === 0 && (data.failed ?? 0) > 0) {
      console.warn('[MastiLoop Push] Delivery failed:', data.error || '');
    }
  } catch {
    // Push delivery is best-effort and must never break calls or chat sends
  }
}

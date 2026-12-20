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

export async function subscribeDeviceToWebPush(uid: string): Promise<WebPushSyncResult> {
  if (!uid) return { ok: false, reason: 'signed-out' };
  if (!isWebPushSupported()) return { ok: false, reason: 'unsupported' };
  if (Notification.permission !== 'granted') return { ok: false, reason: 'permission-denied' };

  const cfg = await fetchPushServerConfig();
  if (!cfg.configured || !cfg.publicKey) {
    return { ok: false, reason: 'not-configured' };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.publicKey),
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

export async function isCurrentDevicePushSubscribed(): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.ready;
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
    if (!res.ok) return;
    await res.json().catch(() => {});
  } catch {
    // Push delivery is best-effort and must never break calls or chat sends
  }
}

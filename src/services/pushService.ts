import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export interface PushServerConfig {
  configured: boolean;
  keyPairValid?: boolean | null;
  publicKey: string | null;
}

export interface LastPushDiagnostic {
  label: string;
  atMs: number;
  ok: boolean;
}

export interface PushDiagnosticsSnapshot {
  swActive: boolean;
  hasLocalSub: boolean;
  firestoreSaved: boolean;
  listOk: boolean | null;
  keyMismatch: boolean;
  lastPush: LastPushDiagnostic | null;
}

const LAST_PUSH_DIAG_KEY = 'mastiloop_last_push_diag_v1';
const PUSH_OPTED_OUT_KEY = 'mastiloop_push_opted_out_v1';
const PUSH_ACTIVE_KEY = 'mastiloop_push_active_v1';

export function isPushExplicitlyOptedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PUSH_OPTED_OUT_KEY) === 'true';
  } catch {
    return false;
  }
}

function setPushExplicitlyOptedOut(optedOut: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (optedOut) {
      window.localStorage.setItem(PUSH_OPTED_OUT_KEY, 'true');
    } else {
      window.localStorage.removeItem(PUSH_OPTED_OUT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedPushActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PUSH_ACTIVE_KEY) === 'true' && !isPushExplicitlyOptedOut();
  } catch {
    return false;
  }
}

function setCachedPushActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(PUSH_ACTIVE_KEY, 'true');
    } else {
      window.localStorage.removeItem(PUSH_ACTIVE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedPushServerConfig(): PushServerConfig | null {
  return cachedServerConfig;
}

export function getLastPushDiagnostic(): LastPushDiagnostic | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_PUSH_DIAG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastPushDiagnostic>;
    if (typeof parsed.label !== 'string' || typeof parsed.atMs !== 'number') return null;
    return { label: parsed.label, atMs: parsed.atMs, ok: Boolean(parsed.ok) };
  } catch {
    return null;
  }
}

function recordLastPushDiagnostic(label: string, ok: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LAST_PUSH_DIAG_KEY,
      JSON.stringify({ label: label.slice(0, 160), atMs: Date.now(), ok }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface WebPushSyncResult {
  ok: boolean;
  reason?: 'unsupported' | 'permission-denied' | 'not-configured' | 'signed-out' | 'opted-out' | 'error';
  subscriptionId?: string;
  error?: string;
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
      return cachedServerConfig || { configured: false, publicKey: null };
    }
    const data = (await res.json()) as {
      configured?: unknown;
      keyPairValid?: unknown;
      publicKey?: unknown;
    };
    const configured =
      data.configured === true &&
      typeof data.publicKey === 'string' &&
      data.publicKey.length > 0;
    const keyPairValid =
      typeof data.keyPairValid === 'boolean' ? data.keyPairValid : configured ? true : null;
    cachedServerConfig = {
      configured,
      keyPairValid,
      publicKey: configured ? (data.publicKey as string) : null,
    };
    cachedConfigFetchedAt = Date.now();
    return cachedServerConfig;
  } catch {
    return cachedServerConfig || { configured: false, publicKey: null };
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
      existing = await navigator.serviceWorker.getRegistration();
    }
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

async function deleteExpiredPushSubscriptions(uid: string, expiredSubIds: unknown): Promise<void> {
  if (!uid || !Array.isArray(expiredSubIds) || expiredSubIds.length === 0) return;
  const uniqueIds = Array.from(
    new Set(
      expiredSubIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id)),
    ),
  );
  await Promise.all(
    uniqueIds.map((subId) =>
      deleteDoc(doc(db, 'users', uid, 'pushSubscriptions', subId)).catch(() => {}),
    ),
  );
}

async function postPushWithTokenRetry(
  body: Record<string, unknown>,
  options?: { keepalive?: boolean },
): Promise<Response | null> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return null;

  const sendOnce = async (forceRefresh: boolean) => {
    const idToken = await currentUser.getIdToken(forceRefresh);
    return fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
      ...(options?.keepalive ? { keepalive: true } : {}),
    });
  };

  let res = await sendOnce(false);
  if (res.status === 401) {
    res = await sendOnce(true);
  }
  return res;
}

export async function subscribeDeviceToWebPush(
  uid: string,
  options?: { explicit?: boolean },
): Promise<WebPushSyncResult> {
  if (!uid) return { ok: false, reason: 'signed-out' };
  if (!isWebPushSupported()) return { ok: false, reason: 'unsupported' };
  if (Notification.permission !== 'granted') return { ok: false, reason: 'permission-denied' };
  if (options?.explicit) {
    setPushExplicitlyOptedOut(false);
  } else if (isPushExplicitlyOptedOut()) {
    return { ok: false, reason: 'opted-out' };
  }

  const cfg = await fetchPushServerConfig(options?.explicit === true);
  if (!cfg.configured || !cfg.publicKey) {
    return { ok: false, reason: 'not-configured' };
  }

  try {
    const registration = await ensureServiceWorkerReady(7000);
    if (!registration) {
      return {
        ok: false,
        reason: 'error',
        error: 'Service worker is not ready yet. Please refresh the app.',
      };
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
      return {
        ok: false,
        reason: 'error',
        error: 'Browser returned an incomplete push subscription.',
      };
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

    setCachedPushActive(true);
    return { ok: true, subscriptionId: subId };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/pushSubscriptions`);
    } catch {
      // Already logged cleanly via handleFirestoreError; avoid unhandled rejection during background sync
    }
    return {
      ok: false,
      reason: 'error',
      error: rawMsg.includes('permission') || rawMsg.includes('PERMISSION_DENIED')
        ? 'Finish signing in / profile setup first, then turn on alerts.'
        : 'Could not sync push alerts on this device right now.',
    };
  }
}

export async function getPushDiagnosticsSnapshot(
  expectedPublicKey?: string | null,
  uid?: string | null,
): Promise<PushDiagnosticsSnapshot> {
  const lastPush = getLastPushDiagnostic();
  if (!isWebPushSupported()) {
    return {
      swActive: false,
      hasLocalSub: false,
      firestoreSaved: false,
      listOk: null,
      keyMismatch: false,
      lastPush,
    };
  }
  try {
    const registration = await ensureServiceWorkerReady(4500);
    const swActive = Boolean(registration?.active);
    if (!registration) {
      return {
        swActive: false,
        hasLocalSub: false,
        firestoreSaved: false,
        listOk: null,
        keyMismatch: false,
        lastPush,
      };
    }
    const sub = await registration.pushManager.getSubscription();
    if (!sub) {
      setCachedPushActive(false);
      return {
        swActive,
        hasLocalSub: false,
        firestoreSaved: false,
        listOk: null,
        keyMismatch: false,
        lastPush,
      };
    }
    let keyMismatch = false;
    if (expectedPublicKey) {
      const expectedKey = urlBase64ToUint8Array(expectedPublicKey);
      keyMismatch = !applicationServerKeysMatch(sub.options?.applicationServerKey, expectedKey);
    }
    let firestoreSaved = false;
    let listOk: boolean | null = null;
    if (uid && sub.endpoint) {
      const subId = await computeSubscriptionId(sub.endpoint);
      const snap = await getDoc(doc(db, 'users', uid, 'pushSubscriptions', subId)).catch(() => null);
      firestoreSaved = Boolean(snap && snap.exists());
      try {
        await getDocs(query(collection(db, 'users', uid, 'pushSubscriptions'), limit(1)));
        listOk = true;
      } catch {
        listOk = false;
      }
    }
    if (!keyMismatch && (!uid || firestoreSaved)) {
      setCachedPushActive(true);
    }
    return { swActive, hasLocalSub: true, firestoreSaved, listOk, keyMismatch, lastPush };
  } catch {
    return {
      swActive: false,
      hasLocalSub: false,
      firestoreSaved: false,
      listOk: null,
      keyMismatch: false,
      lastPush,
    };
  }
}

export async function isCurrentDevicePushSubscribed(
  expectedPublicKey?: string | null,
  uid?: string | null,
): Promise<boolean> {
  const snap = await getPushDiagnosticsSnapshot(expectedPublicKey, uid);
  return snap.hasLocalSub && !snap.keyMismatch && (!uid || snap.firestoreSaved);
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<void> {
  setPushExplicitlyOptedOut(true);
  setCachedPushActive(false);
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
  options?: { delaySec?: number; kind?: 'message' | 'call' },
): Promise<{ ok: boolean; sent: number; warning?: string; error?: string }> {
  if (!uid || typeof window === 'undefined') {
    return { ok: false, sent: 0, error: 'Sign in first to test closed-app push.' };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== uid) {
    return { ok: false, sent: 0, error: 'Verify your account email first.' };
  }
  const delaySec =
    typeof options?.delaySec === 'number' && Number.isFinite(options.delaySec)
      ? Math.min(6, Math.max(0, Math.floor(options.delaySec)))
      : 0;
  const kind = options?.kind === 'call' ? 'call' : 'message';
  let subId = '';
  try {
    const reg = await ensureServiceWorkerReady(2000);
    const sub = await reg?.pushManager.getSubscription();
    if (sub?.endpoint) {
      subId = await computeSubscriptionId(sub.endpoint);
    }
  } catch {
    // Proceed without subId fallback
  }
  try {
    const res = await postPushWithTokenRetry(
      {
        targetUid: uid,
        payload: {
          type: 'self-test',
          kind,
          delaySec,
          ...(subId ? { subId } : {}),
          title: kind === 'call' ? 'MastiLoop Call Test' : 'MastiLoop',
          body:
            delaySec > 0
              ? 'Closed-app background push woke up this device!'
              : 'Closed-app & mobile push notification is working!',
        },
      },
      { keepalive: true },
    );
    if (!res) {
      return { ok: false, sent: 0, error: 'Verify your account email first.' };
    }
    const data = (await res.json().catch(() => ({}))) as {
      attempted?: number;
      sent?: number;
      failed?: number;
      expiredSubIds?: string[];
      warning?: string;
      error?: string;
    };
    if (Array.isArray(data.expiredSubIds) && data.expiredSubIds.length > 0) {
      void deleteExpiredPushSubscriptions(uid, data.expiredSubIds);
    }
    if (!res.ok) {
      const msg = data.error || `Push server error (HTTP ${res.status}).`;
      recordLastPushDiagnostic(`Test push failed: ${msg}`, false);
      return { ok: false, sent: 0, error: msg };
    }
    const sent = typeof data.sent === 'number' ? data.sent : 0;
    const failed = typeof data.failed === 'number' ? data.failed : 0;
    if (sent > 0) {
      const warnSuffix =
        data.warning === 'list_denied_get_ok'
          ? ' (warning: list rule denied, single-doc OK)'
          : '';
      recordLastPushDiagnostic(`Test ${kind} push delivered to ${sent} device(s)${warnSuffix}.`, true);
      return {
        ok: true,
        sent,
        ...(data.warning ? { warning: data.warning } : {}),
      };
    }
    const errText =
      failed > 0
        ? data.error || 'Push service rejected this device subscription.'
        : 'No active push subscription found for this device. Tap Turn off then Turn on.';
    recordLastPushDiagnostic(`Test ${kind} push: ${errText}`, false);
    return { ok: false, sent: 0, error: errText };
  } catch {
    const msg = 'Network error sending test push.';
    recordLastPushDiagnostic(msg, false);
    return { ok: false, sent: 0, error: msg };
  }
}

export async function sendServerWebPush(
  targetUid: string,
  payload: ServerPushPayload,
): Promise<void> {
  if (!targetUid || typeof window === 'undefined') return;
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid === targetUid) return;

  const label = payload.type === 'incoming-call' ? 'Call push' : 'Message push';
  try {
    let cfg = await fetchPushServerConfig();
    if (!cfg.configured && payload.type === 'incoming-call') {
      cfg = await fetchPushServerConfig(true);
    }
    if (!cfg.configured) {
      recordLastPushDiagnostic(`${label}: server VAPID keys not configured.`, false);
      return;
    }
    if (cfg.keyPairValid === false) {
      recordLastPushDiagnostic(`${label}: server VAPID key pair mismatch.`, false);
      return;
    }
    const res = await postPushWithTokenRetry(
      { targetUid, payload },
      { keepalive: true },
    );
    if (!res) return;
    const data = (await res.json().catch(() => ({}))) as {
      attempted?: number;
      sent?: number;
      failed?: number;
      error?: string;
    };
    if (!res.ok) {
      const msg = `${label} failed (HTTP ${res.status}): ${data.error || 'rejected'}`;
      recordLastPushDiagnostic(msg, false);
      console.warn('[MastiLoop Push] Request failed:', res.status, data.error || '');
      return;
    }
    const sent = typeof data.sent === 'number' ? data.sent : 0;
    const failed = typeof data.failed === 'number' ? data.failed : 0;
    if (sent > 0) {
      recordLastPushDiagnostic(`${label} sent to ${sent} device(s).`, true);
    } else if (failed > 0) {
      const msg = `${label} rejected: ${data.error || 'push service error'}`;
      recordLastPushDiagnostic(msg, false);
      console.warn('[MastiLoop Push] Delivery failed:', data.error || '');
    } else {
      recordLastPushDiagnostic(`${label}: friend has 0 devices registered for background alerts.`, false);
    }
  } catch {
    // Push delivery is best-effort and must never break calls or chat sends
  }
}

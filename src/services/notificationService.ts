import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { UserNotification, UserNotificationType } from '../types';
import {
  buildDeterministicNotificationId,
  clampNotificationSnippet,
  formatNotificationCopy,
  NOTIFICATION_LIMITS,
  sanitizeNotificationId,
  sortNotificationsNewestFirst,
} from '../utils/notificationLogic';
import { sendServerWebPush } from './pushService';

const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SAFE_USERNAME = /^[a-z0-9_]{3,24}$/;

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function normalizeHexColor(color: string | undefined | null): string {
  const c = (color ?? '').trim();
  return SAFE_HEX_COLOR.test(c) ? c : '#6C4CF1';
}

function normalizeActorName(name: string | undefined | null): string {
  const clean = (name ?? '').trim();
  return (clean || 'Member').slice(0, NOTIFICATION_LIMITS.ACTOR_NAME_MAX);
}

function normalizeActorInitials(initials: string | undefined | null, fallbackName: string): string {
  const clean = (initials ?? '').trim().toUpperCase();
  if (clean.length >= 1) return clean.slice(0, NOTIFICATION_LIMITS.ACTOR_INITIALS_MAX);
  return fallbackName.slice(0, 2).toUpperCase() || 'ML';
}

function normalizeOptionalUrl(url: string | undefined | null): string | undefined {
  const clean = (url ?? '').trim();
  if (!clean) return undefined;
  if (!/^https?:\/\//i.test(clean)) return undefined;
  return clean.slice(0, NOTIFICATION_LIMITS.PREVIEW_URL_MAX);
}

function mapDocToNotification(docSnap: QueryDocumentSnapshot): UserNotification {
  const data = docSnap.data();
  const type = String(data.type || 'friend_post') as UserNotificationType;
  return {
    id: String(data.id || docSnap.id),
    recipientUid: String(data.recipientUid || ''),
    actorUid: String(data.actorUid || ''),
    actorName: String(data.actorName || 'Member'),
    actorUsername: typeof data.actorUsername === 'string' ? data.actorUsername : undefined,
    actorInitials: String(data.actorInitials || 'ML'),
    actorColor: normalizeHexColor(typeof data.actorColor === 'string' ? data.actorColor : undefined),
    actorPhotoURL: typeof data.actorPhotoURL === 'string' ? data.actorPhotoURL : undefined,
    type,
    targetId: String(data.targetId || ''),
    targetPreviewUrl: typeof data.targetPreviewUrl === 'string' ? data.targetPreviewUrl : undefined,
    snippet: String(data.snippet || ''),
    read: Boolean(data.read),
    createdAtMs: toMillis(data.createdAt),
  };
}

export interface CreateNotificationInput {
  recipientUid: string;
  actorUid: string;
  actorName: string;
  actorUsername?: string;
  actorInitials: string;
  actorColor: string;
  actorPhotoURL?: string;
  type: UserNotificationType;
  targetId: string;
  targetPreviewUrl?: string;
  snippet?: string;
  skipPush?: boolean;
}

function buildNotificationPayload(input: CreateNotificationInput, notificationId: string) {
  const actorName = normalizeActorName(input.actorName);
  const actorInitials = normalizeActorInitials(input.actorInitials, actorName);
  const actorColor = normalizeHexColor(input.actorColor);
  const actorUsername = (input.actorUsername ?? '').toLowerCase().trim();
  const actorPhotoURL = normalizeOptionalUrl(input.actorPhotoURL);
  const targetPreviewUrl = normalizeOptionalUrl(input.targetPreviewUrl);
  const targetId = sanitizeNotificationId(input.targetId || 'home');
  const snippet = clampNotificationSnippet(input.snippet ?? '');

  const payload: Record<string, unknown> = {
    id: notificationId,
    recipientUid: input.recipientUid,
    actorUid: input.actorUid,
    actorName,
    actorInitials,
    actorColor,
    type: input.type,
    targetId,
    snippet,
    read: false,
    createdAt: serverTimestamp(),
  };

  if (SAFE_USERNAME.test(actorUsername)) {
    payload.actorUsername = actorUsername;
  }
  if (actorPhotoURL) {
    payload.actorPhotoURL = actorPhotoURL;
  }
  if (targetPreviewUrl) {
    payload.targetPreviewUrl = targetPreviewUrl;
  }

  return payload;
}

export function subscribeToUserNotifications(
  uid: string,
  onData: (items: UserNotification[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(NOTIFICATION_LIMITS.LIST_LIMIT),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = sortNotificationsNewestFirst(snapshot.docs.map(mapDocToNotification));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (handled) {
        onError?.(handled);
      }
    },
  );
}

/**
 * Best-effort notification write: never throws into the primary user action
 * (e.g. if recipient blocked the actor, doc already exists for deterministic IDs, or quota hit).
 */
function dispatchActivityPush(input: CreateNotificationInput, notificationId: string): void {
  // Friend requests have no friendship/directThread yet, so Firestore rules block push lookup.
  if (input.type === 'friend_request' || input.skipPush) return;
  const actorName = normalizeActorName(input.actorName);
  const copy = formatNotificationCopy({
    type: input.type,
    actorName,
    snippet: clampNotificationSnippet(input.snippet ?? ''),
  });
  const body = copy.detail ? `${copy.actionText} ${copy.detail}` : copy.actionText;
  const url =
    input.type === 'room_invite' && input.targetId
      ? `/?tab=rooms&roomId=${encodeURIComponent(input.targetId)}`
      : '/?tab=home';
  void sendServerWebPush(input.recipientUid, {
    type: 'activity',
    title: actorName,
    body: body.slice(0, 140),
    url,
    icon: normalizeOptionalUrl(input.actorPhotoURL),
    tag: `notif_${notificationId.slice(0, 48)}`,
  });
}

export async function createUserNotification(input: CreateNotificationInput): Promise<void> {
  if (!input.recipientUid || !input.actorUid || input.recipientUid === input.actorUid) return;
  const notificationId = buildDeterministicNotificationId(input.type, input.targetId, input.actorUid);
  const path = `users/${input.recipientUid}/notifications/${notificationId}`;
  try {
    const payload = buildNotificationPayload(input, notificationId);
    await setDoc(doc(db, path), payload);
    dispatchActivityPush(input, notificationId);
  } catch (err) {
    // Non-fatal: deterministic duplicate or recipient block should not fail the primary action.
    console.warn('Notification skipped:', input.type, (err as { code?: string })?.code ?? err);
  }
}

/**
 * Batches multiple notifications (e.g., friend post + @mentions) cleanly within free-tier bounds.
 */
export async function fanoutNotificationsBatch(items: CreateNotificationInput[]): Promise<void> {
  const valid = items.filter((item) => item.recipientUid && item.actorUid && item.recipientUid !== item.actorUid);
  if (valid.length === 0) return;

  const dedupedByRecipient = new Map<string, CreateNotificationInput>();
  for (const item of valid) {
    if (!dedupedByRecipient.has(item.recipientUid)) {
      dedupedByRecipient.set(item.recipientUid, item);
    }
  }

  const bounded = Array.from(dedupedByRecipient.values()).slice(
    0,
    NOTIFICATION_LIMITS.MAX_FRIEND_POST_FANOUT + NOTIFICATION_LIMITS.MAX_MENTIONS_PER_ITEM,
  );

  try {
    const batch = writeBatch(db);
    for (const item of bounded) {
      const notificationId = buildDeterministicNotificationId(item.type, item.targetId, item.actorUid);
      const ref = doc(db, 'users', item.recipientUid, 'notifications', notificationId);
      batch.set(ref, buildNotificationPayload(item, notificationId));
    }
    await batch.commit();
    // Cap fanout push calls to keep requests lightweight on mobile.
    bounded.slice(0, 10).forEach((item) => {
      const notificationId = buildDeterministicNotificationId(item.type, item.targetId, item.actorUid);
      dispatchActivityPush(item, notificationId);
    });
  } catch (err) {
    // Fall back to individual best-effort creates so one blocked recipient doesn't drop everyone else's alert.
    console.warn('Notification batch fallback:', (err as { code?: string })?.code ?? err);
    await Promise.allSettled(bounded.map((item) => createUserNotification(item)));
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, path), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, unreadIds: string[]): Promise<void> {
  if (!uid || unreadIds.length === 0) return;
  const bounded = unreadIds.slice(0, NOTIFICATION_LIMITS.LIST_LIMIT);
  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const id of bounded) {
      batch.update(doc(db, 'users', uid, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserNotification(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

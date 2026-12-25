import crypto from 'node:crypto';
import * as webPush from 'web-push';
import { verifyFirebaseIdToken } from './mediaUploadCore.mjs';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_CONV_ID_PATTERN = /^[a-zA-Z0-9_-]{1,260}$/;
const MAX_PUSHES_PER_MINUTE = 30;
const RATE_WINDOW_MS = 60_000;

/** @type {Map<string, number[]>} */
const senderRateBuckets = new Map();

/**
 * Generates a fresh P-256 VAPID key pair for server-side Web Push.
 */
export function generateServerVapidKeys() {
  return webPush.generateVAPIDKeys();
}

/**
 * @param {Record<string, string | undefined>} [env]
 */
function cleanEnvValue(value) {
  return String(value || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

/**
 * Mathematically verifies that a base64url VAPID public/private key pair matches on P-256.
 * `web-push.setVapidDetails()` only checks string length and will silently accept mismatched pairs.
 * @param {string} publicKey
 * @param {string} privateKey
 */
export function validateVapidKeyPair(publicKey, privateKey) {
  if (!publicKey || !privateKey) return null;
  try {
    const privBuf = Buffer.from(privateKey, 'base64url');
    const pubBuf = Buffer.from(publicKey, 'base64url');
    if (privBuf.length !== 32 || pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
      return false;
    }
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.setPrivateKey(privBuf);
    return ecdh.getPublicKey().equals(pubBuf);
  } catch {
    return false;
  }
}

export function getVapidConfig(env = process.env) {
  const publicKey = cleanEnvValue(env.VAPID_PUBLIC_KEY || env.VITE_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvValue(env.VAPID_PRIVATE_KEY);
  const rawSubject = cleanEnvValue(env.VAPID_SUBJECT);
  let subject = 'mailto:support@mastiloop.app';
  if (rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')) {
    subject = rawSubject;
  } else if (rawSubject.includes('@') && !rawSubject.includes(' ')) {
    subject = `mailto:${rawSubject}`;
  }

  const configured = Boolean(publicKey && privateKey);
  const keyPairValid = configured ? validateVapidKeyPair(publicKey, privateKey) : null;

  return {
    configured,
    keyPairValid,
    publicKey,
    privateKey,
    subject,
  };
}

/**
 * @param {unknown} value
 * @param {number} maxLength
 */
function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/**
 * @param {unknown} value
 */
function cleanHttpsUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return '';
  if (trimmed.startsWith('https://')) return trimmed;
  return '';
}

/**
 * @param {unknown} rawBody
 */
export function sanitizePushRequest(rawBody) {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, error: 'Invalid push request body.' };
  }
  const body = /** @type {Record<string, unknown>} */ (rawBody);
  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  if (!SAFE_ID_PATTERN.test(targetUid)) {
    return { ok: false, error: 'Invalid recipient user ID.' };
  }

  const rawPayload =
    body.payload && typeof body.payload === 'object'
      ? /** @type {Record<string, unknown>} */ (body.payload)
      : {};
  const type = typeof rawPayload.type === 'string' ? rawPayload.type.trim().toLowerCase() : '';

  if (type === 'incoming-call') {
    const mode = rawPayload.mode === 'video' ? 'video' : 'voice';
    const callId =
      typeof rawPayload.callId === 'string' && SAFE_ID_PATTERN.test(rawPayload.callId.trim())
        ? rawPayload.callId.trim()
        : '';
    const channelId =
      typeof rawPayload.channelId === 'string' &&
      /^[a-zA-Z0-9:_-]{2,128}$/.test(rawPayload.channelId.trim())
        ? rawPayload.channelId.trim()
        : '';
    const callerName = cleanText(rawPayload.callerName, 40) || 'Someone';
    const callerPhotoURL = cleanHttpsUrl(rawPayload.callerPhotoURL);
    return {
      ok: true,
      targetUid,
      payload: {
        type: 'incoming-call',
        callId,
        channelId,
        mode,
        callerName,
        ...(callerPhotoURL ? { callerPhotoURL } : {}),
      },
      ttl: 60,
      urgency: 'high',
    };
  }

  if (type === 'chat-message') {
    const conversationId =
      typeof rawPayload.conversationId === 'string' &&
      SAFE_CONV_ID_PATTERN.test(rawPayload.conversationId.trim())
        ? rawPayload.conversationId.trim()
        : '';
    const senderName = cleanText(rawPayload.senderName, 40) || 'New message';
    const senderPhotoURL = cleanHttpsUrl(rawPayload.senderPhotoURL);
    const text = cleanText(rawPayload.text ?? rawPayload.body, 140);
    const isVoiceNote = rawPayload.isVoiceNote === true;
    const mediaType =
      rawPayload.mediaType === 'image' || rawPayload.mediaType === 'video'
        ? rawPayload.mediaType
        : undefined;
    return {
      ok: true,
      targetUid,
      payload: {
        type: 'chat-message',
        conversationId,
        senderName,
        body: text,
        ...(senderPhotoURL ? { senderPhotoURL } : {}),
        ...(isVoiceNote ? { isVoiceNote: true } : {}),
        ...(mediaType ? { mediaType } : {}),
      },
      ttl: 86_400,
      urgency: 'high',
    };
  }

  if (type === 'self-test') {
    const title = cleanText(rawPayload.title, 40) || 'MastiLoop';
    const text = cleanText(rawPayload.body ?? rawPayload.text, 140) || 'Background push notifications are working!';
    const rawDelay = typeof rawPayload.delaySec === 'number' ? rawPayload.delaySec : 0;
    const delaySec = Number.isFinite(rawDelay) ? Math.min(6, Math.max(0, Math.floor(rawDelay))) : 0;
    const kind = rawPayload.kind === 'call' ? 'call' : 'message';
    const subId =
      typeof rawPayload.subId === 'string' && SAFE_ID_PATTERN.test(rawPayload.subId.trim())
        ? rawPayload.subId.trim()
        : '';
    return {
      ok: true,
      targetUid,
      payload:
        kind === 'call'
          ? {
              type: 'incoming-call',
              callId: 'test-call-closed',
              mode: 'video',
              callerName: title,
            }
          : {
              type: 'chat-message',
              conversationId: 'test-push',
              senderName: title,
              body: text,
            },
      ttl: 120,
      urgency: 'high',
      isSelfTest: true,
      delaySec,
      ...(subId ? { subId } : {}),
    };
  }

  return { ok: false, error: 'Unsupported push notification type.' };
}

/**
 * @param {string} senderUid
 * @param {number} [nowMs]
 */
export function checkPushRateLimit(senderUid, nowMs = Date.now()) {
  const existing = senderRateBuckets.get(senderUid) || [];
  const recent = existing.filter((ts) => nowMs - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_PUSHES_PER_MINUTE) {
    senderRateBuckets.set(senderUid, recent);
    return false;
  }
  recent.push(nowMs);
  senderRateBuckets.set(senderUid, recent);
  return true;
}

/**
 * @param {unknown} rawDoc
 */
export function parseFirestoreSubscriptionDoc(rawDoc) {
  if (!rawDoc || typeof rawDoc !== 'object') return null;
  const doc = /** @type {{ name?: string; fields?: Record<string, { stringValue?: string }> }} */ (
    rawDoc
  );
  const fields = doc.fields;
  if (!fields || typeof fields !== 'object') return null;
  const endpoint = typeof fields.endpoint?.stringValue === 'string'
    ? fields.endpoint.stringValue.trim()
    : '';
  const p256dh = typeof fields.p256dh?.stringValue === 'string'
    ? fields.p256dh.stringValue.trim()
    : '';
  const auth = typeof fields.auth?.stringValue === 'string'
    ? fields.auth.stringValue.trim()
    : '';
  const nameId =
    typeof doc.name === 'string' && doc.name.includes('/')
      ? doc.name.split('/').pop()?.trim() || ''
      : '';
  const id =
    typeof fields.id?.stringValue === 'string' && fields.id.stringValue.trim()
      ? fields.id.stringValue.trim()
      : nameId;
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
  return {
    id,
    endpoint,
    keys: { p256dh, auth },
  };
}

/**
 * Reads recipient push subscriptions via Firestore REST using the caller's verified ID token,
 * so Firestore security rules enforce friend/thread permissions with zero IAM secrets.
 * Fetches up to 100 docs across pages so stale subscriptions never hide an active phone.
 * @param {{
 *   targetUid: string;
 *   idToken: string;
 *   projectId: string;
 *   databaseId: string;
 *   fetchImpl?: typeof fetch;
 * }} params
 */
export async function fetchTargetPushSubscriptions({
  targetUid,
  idToken,
  projectId,
  databaseId,
  fetchImpl = fetch,
}) {
  if (!projectId || !databaseId) {
    return { ok: false, status: 503, subscriptions: [], error: 'Firestore config missing.' };
  }
  const baseUrl =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(databaseId)}` +
    `/documents/users/${encodeURIComponent(targetUid)}/pushSubscriptions?pageSize=50`;

  /** @type {Array<{ id: string; endpoint: string; keys: { p256dh: string; auth: string } }>} */
  const subscriptions = [];
  const seenEndpoints = new Set();
  let pageToken = '';

  for (let page = 0; page < 2; page += 1) {
    const url = pageToken
      ? `${baseUrl}&pageToken=${encodeURIComponent(pageToken)}`
      : baseUrl;

    let res;
    try {
      res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      return { ok: false, status: 502, subscriptions: [], error: 'Could not reach Firestore.' };
    }

    if (res.status === 403 || res.status === 401) {
      let fsStatus = '';
      let fsMsg = '';
      try {
        const errBody = await res.json();
        const rawStatus = errBody?.error?.status;
        if (typeof rawStatus === 'string' && /^[A-Z_]{3,40}$/.test(rawStatus.trim())) {
          fsStatus = rawStatus.trim();
        }
        const rawMsg = errBody?.error?.message;
        if (typeof rawMsg === 'string' && rawMsg.trim()) {
          fsMsg = rawMsg.replace(/projects\/[^\s]+/gi, '[db]').replace(/\s+/g, ' ').trim().slice(0, 90);
        }
      } catch {
        // Keep empty status when body is not JSON
      }
      if (res.status === 401) {
        return {
          ok: false,
          status: 401,
          subscriptions: [],
          error: `Push auth rejected (HTTP 401${fsStatus ? `: ${fsStatus}` : ''}). Please sign out and sign back in.`,
        };
      }
      return {
        ok: false,
        status: 403,
        subscriptions: [],
        error: `Push list denied (HTTP 403${fsStatus ? `: ${fsStatus}` : ''}${fsMsg ? ` — ${fsMsg}` : ''}).`,
      };
    }
    if (res.status === 404) {
      break;
    }
    if (!res.ok) {
      return { ok: false, status: 502, subscriptions: [], error: 'Failed to load push targets.' };
    }

    let data;
    try {
      data = await res.json();
    } catch {
      return { ok: false, status: 502, subscriptions: [], error: 'Invalid Firestore response.' };
    }

    const docs = Array.isArray(data?.documents) ? data.documents : [];
    for (const doc of docs) {
      const parsed = parseFirestoreSubscriptionDoc(doc);
      if (parsed && !seenEndpoints.has(parsed.endpoint)) {
        seenEndpoints.add(parsed.endpoint);
        subscriptions.push(parsed);
      }
    }

    pageToken = typeof data?.nextPageToken === 'string' ? data.nextPageToken.trim() : '';
    if (!pageToken) break;
  }

  return { ok: true, status: 200, subscriptions };
}

/**
 * @param {string | undefined} authHeader
 */
function extractBearerToken(authHeader) {
  if (!authHeader || typeof authHeader !== 'string') return '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : '';
}

/**
 * @param {{
 *   method?: string;
 *   headers?: Record<string, string | string[] | undefined>;
 *   body?: Record<string, unknown>;
 *   env?: Record<string, string | undefined>;
 *   firebaseApiKey: string;
 *   projectId: string;
 *   databaseId: string;
 *   fetchImpl?: typeof fetch;
 *   webPushLib?: typeof webPush;
 * }} params
 */
export async function handlePushRequest({
  method,
  headers = {},
  body = {},
  env = process.env,
  firebaseApiKey,
  projectId,
  databaseId,
  fetchImpl = fetch,
  webPushLib = webPush,
}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  if (upperMethod === 'OPTIONS') {
    return { status: 204, json: null };
  }

  const vapid = getVapidConfig(env);

  if (upperMethod === 'GET') {
    return {
      status: 200,
      json: {
        configured: vapid.configured,
        keyPairValid: vapid.keyPairValid,
        publicKey: vapid.configured ? vapid.publicKey : null,
      },
    };
  }

  if (upperMethod !== 'POST') {
    return { status: 405, json: { error: 'Method not allowed.' } };
  }

  if (!vapid.configured) {
    return {
      status: 503,
      json: {
        configured: false,
        sent: 0,
        error: 'Web Push VAPID keys are not configured on the server yet.',
      },
    };
  }

  if (webPushLib === webPush && vapid.keyPairValid === false) {
    return {
      status: 503,
      json: {
        configured: true,
        keyPairValid: false,
        sent: 0,
        error: 'Server VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY do not match. Regenerate the pair and update server env vars.',
      },
    };
  }

  const rawAuth = headers.authorization ?? headers.Authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const verified = await verifyFirebaseIdToken(authHeader, firebaseApiKey, fetchImpl);
  if (!verified.ok) {
    const pushError = String(verified.error || 'Authentication required.').replace(
      /uploading photos/gi,
      'sending push notifications',
    );
    return { status: verified.status, json: { error: pushError } };
  }

  const idToken = extractBearerToken(authHeader);
  if (!checkPushRateLimit(verified.uid)) {
    return { status: 429, json: { error: 'Too many push notifications sent. Try again shortly.' } };
  }

  const sanitized = sanitizePushRequest(body);
  if (!sanitized.ok) {
    return { status: 400, json: { error: sanitized.error } };
  }
  if (sanitized.isSelfTest && sanitized.targetUid !== verified.uid) {
    return { status: 403, json: { error: 'Self-test push can only target your own device.' } };
  }
  if (!sanitized.isSelfTest && sanitized.targetUid === verified.uid) {
    return { status: 200, json: { configured: true, sent: 0, failed: 0 } };
  }

  let lookup = await fetchTargetPushSubscriptions({
    targetUid: sanitized.targetUid,
    idToken,
    projectId,
    databaseId,
    fetchImpl,
  });
  let listFallbackUsed = false;
  if (!lookup.ok && lookup.status === 403 && sanitized.isSelfTest && sanitized.subId) {
    try {
      const singleUrl =
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
        `/databases/${encodeURIComponent(databaseId)}` +
        `/documents/users/${encodeURIComponent(sanitized.targetUid)}/pushSubscriptions/${encodeURIComponent(sanitized.subId)}`;
      const singleRes = await fetchImpl(singleUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (singleRes.ok) {
        const singleDoc = await singleRes.json();
        const parsedSingle = parseFirestoreSubscriptionDoc(singleDoc);
        if (parsedSingle) {
          lookup = { ok: true, status: 200, subscriptions: [parsedSingle] };
          listFallbackUsed = true;
        }
      } else {
        const singleErr = await singleRes.json().catch(() => null);
        const sCode =
          typeof singleErr?.error?.status === 'string'
            ? singleErr.error.status.trim().slice(0, 32)
            : String(singleRes.status);
        lookup = {
          ...lookup,
          error: `${lookup.error} Single-doc GET: ${singleRes.status} (${sCode}). DB: ...${String(databaseId).slice(-6)}.`,
        };
      }
    } catch {
      // Keep original list lookup error
    }
  }
  if (!lookup.ok) {
    return { status: lookup.status, json: { error: lookup.error } };
  }
  if (lookup.subscriptions.length === 0) {
    return { status: 200, json: { configured: true, sent: 0, failed: 0 } };
  }

  try {
    webPushLib.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch {
    return {
      status: 503,
      json: {
        configured: false,
        sent: 0,
        error: 'Server VAPID keys are invalid. Check VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.',
      },
    };
  }

  if (sanitized.isSelfTest && sanitized.delaySec && sanitized.delaySec > 0) {
    await new Promise((resolve) => setTimeout(resolve, sanitized.delaySec * 1000));
  }

  const jsonPayload = JSON.stringify(sanitized.payload);
  let sent = 0;
  let failed = 0;
  const expiredSubIds = [];
  let lastFailureStatus = 0;
  let lastFailureHint = '';

  await Promise.all(
    lookup.subscriptions.map(async (sub) => {
      try {
        await webPushLib.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          jsonPayload,
          {
            TTL: sanitized.ttl,
            urgency: sanitized.urgency,
          },
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number(err.statusCode)
            : 0;
        const bodyText =
          err && typeof err === 'object' && 'body' in err
            ? String(err.body || '').slice(0, 140)
            : '';
        if (statusCode) {
          lastFailureStatus = statusCode;
        }
        if ((statusCode === 404 || statusCode === 410) && sub.id) {
          expiredSubIds.push(sub.id);
          lastFailureHint = 'Subscription expired on this device. Turn notifications off and back on.';
        } else if (statusCode === 401 || statusCode === 403 || /vapid|jwt/i.test(bodyText)) {
          lastFailureHint = 'VAPID key mismatch. Turn notifications off and back on, then retest.';
        } else if (statusCode === 400) {
          lastFailureHint = 'Push service rejected the alert payload. Check VAPID keys.';
        } else if (!lastFailureHint) {
          lastFailureHint = statusCode
            ? `Push service returned HTTP ${statusCode}.`
            : 'Could not reach the mobile push service.';
        }
      }
    }),
  );

  return {
    status: 200,
    json: {
      configured: true,
      attempted: lookup.subscriptions.length,
      sent,
      failed,
      expiredSubIds,
      ...(listFallbackUsed ? { warning: 'list_denied_get_ok' } : {}),
      ...(sent === 0 && failed > 0
        ? {
            lastFailureStatus,
            error: lastFailureHint,
          }
        : {}),
    },
  };
}

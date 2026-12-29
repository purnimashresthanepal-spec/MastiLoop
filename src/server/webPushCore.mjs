import crypto from 'node:crypto';
import * as webPush from 'web-push';
import { verifyFirebaseIdToken } from './mediaUploadCore.mjs';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_CONV_ID_PATTERN = /^[a-zA-Z0-9_-]{1,260}$/;
const MAX_PUSHES_PER_MINUTE = 30;
const RATE_WINDOW_MS = 60_000;

/** @type {Map<string, number[]>} */
const senderRateBuckets = new Map();
/** @type {{ clientEmail: string; accessToken: string; expiresAtMs: number } | null} */
let cachedFcmAccessToken = null;

/**
 * Parses FIREBASE_SERVICE_ACCOUNT_JSON env var for FCM HTTP v1 delivery (optional).
 * @param {Record<string, string | undefined>} [env]
 */
export function getFirebaseServiceAccount(env = process.env) {
  const raw = String(env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const projectId = typeof parsed?.project_id === 'string' ? parsed.project_id.trim() : '';
    const clientEmail = typeof parsed?.client_email === 'string' ? parsed.client_email.trim() : '';
    const privateKey =
      typeof parsed?.private_key === 'string'
        ? parsed.private_key.replace(/\\n/g, '\n').trim()
        : '';
    if (!projectId || !clientEmail || !privateKey.includes('PRIVATE KEY')) {
      return null;
    }
    return { projectId, clientEmail, privateKey };
  } catch {
    return null;
  }
}

/**
 * Builds a high-priority data-only FCM HTTP v1 message so Android's MastiLoopCallService
 * always fires even when the app is completely closed, displaying the native CallStyle pop-up.
 * @param {string} token
 * @param {Record<string, unknown>} payload
 * @param {{ ttl?: number; urgency?: string }} options
 */
export function buildFcmV1Message(token, payload, options = {}) {
  /** @type {Record<string, string>} */
  const data = {};
  for (const [key, value] of Object.entries(payload || {})) {
    if (value === undefined || value === null) continue;
    data[key] = typeof value === 'string' ? value : String(value);
  }
  const isHigh = options.urgency === 'high' || data.type === 'incoming-call' || data.type === 'call-cancelled';
  const ttlSec =
    typeof options.ttl === 'number' && Number.isFinite(options.ttl) && options.ttl > 0
      ? Math.min(86_400, Math.floor(options.ttl))
      : 60;
  return {
    message: {
      token,
      data,
      android: {
        priority: isHigh ? 'HIGH' : 'NORMAL',
        ttl: `${ttlSec}s`,
      },
    },
  };
}

/**
 * @param {{ projectId: string; clientEmail: string; privateKey: string }} sa
 * @param {typeof fetch} fetchImpl
 */
async function fetchFcmAccessToken(sa, fetchImpl) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    cachedFcmAccessToken &&
    cachedFcmAccessToken.clientEmail === sa.clientEmail &&
    cachedFcmAccessToken.expiresAtMs - Date.now() > 60_000
  ) {
    return cachedFcmAccessToken.accessToken;
  }

  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimB64 = Buffer.from(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  ).toString('base64url');
  const unsigned = `${headerB64}.${claimB64}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const sigB64 = signer.sign(sa.privateKey).toString('base64url');
  const assertion = `${unsigned}.${sigB64}`;

  const tokenRes = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`,
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) {
    throw new Error(`OAuth token exchange failed (${tokenRes.status})`);
  }
  const tokenJson = await tokenRes.json();
  const accessToken = typeof tokenJson?.access_token === 'string' ? tokenJson.access_token : '';
  const expiresIn = typeof tokenJson?.expires_in === 'number' ? tokenJson.expires_in : 3000;
  if (!accessToken) {
    throw new Error('Missing access_token in Google OAuth response');
  }
  cachedFcmAccessToken = {
    clientEmail: sa.clientEmail,
    accessToken,
    expiresAtMs: Date.now() + expiresIn * 1000,
  };
  return accessToken;
}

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

  if (type === 'call-cancelled') {
    const mode = rawPayload.mode === 'video' ? 'video' : 'voice';
    const callId =
      typeof rawPayload.callId === 'string' && SAFE_ID_PATTERN.test(rawPayload.callId.trim())
        ? rawPayload.callId.trim()
        : '';
    const callerName = cleanText(rawPayload.callerName, 40) || 'Someone';
    const callerPhotoURL = cleanHttpsUrl(rawPayload.callerPhotoURL);
    return {
      ok: true,
      targetUid,
      payload: {
        type: 'call-cancelled',
        callId,
        mode,
        callerName,
        ...(callerPhotoURL ? { callerPhotoURL } : {}),
      },
      ttl: 120,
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

  if (type === 'activity') {
    const title = cleanText(rawPayload.title, 48) || 'MastiLoop';
    const body = cleanText(rawPayload.body ?? rawPayload.text, 140) || 'You have a new update on MastiLoop';
    const icon = cleanHttpsUrl(rawPayload.icon);
    const rawUrl = typeof rawPayload.url === 'string' ? rawPayload.url.trim() : '';
    const url = rawUrl.startsWith('/') && !rawUrl.startsWith('//') && rawUrl.length <= 180 ? rawUrl : '/';
    const tag =
      typeof rawPayload.tag === 'string' && SAFE_CONV_ID_PATTERN.test(rawPayload.tag.trim())
        ? rawPayload.tag.trim().slice(0, 64)
        : 'mastiloop-activity';
    return {
      ok: true,
      targetUid,
      payload: {
        type: 'activity',
        title,
        body,
        url,
        tag,
        ...(icon ? { icon } : {}),
      },
      ttl: url.startsWith('/?tab=rooms') ? 3600 : 86_400,
      urgency: url.startsWith('/?tab=rooms') ? 'high' : 'normal',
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
  if (senderRateBuckets.size > 1000) {
    for (const [key, timestamps] of senderRateBuckets.entries()) {
      const alive = timestamps.filter((ts) => nowMs - ts < RATE_WINDOW_MS);
      if (alive.length === 0) {
        senderRateBuckets.delete(key);
      } else if (alive.length !== timestamps.length) {
        senderRateBuckets.set(key, alive);
      }
    }
  }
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

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.googleapis.com',
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.samsung.com',
];

function isAllowedPushEndpoint(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 1024) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  if (host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com') {
    return true;
  }
  return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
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
  if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) return null;
  return {
    id,
    endpoint,
    keys: { p256dh, auth },
  };
}

/**
 * Parses the single-document push device registry stored at `/users/{uid}/pushTargets/active`.
 * Reading one fixed document via GET avoids Firestore collection `list` permission issues
 * and reduces each push notification lookup to a single Firestore read.
 * @param {unknown} rawDoc
 */
export function parseFirestorePushTargetsDoc(rawDoc) {
  if (!rawDoc || typeof rawDoc !== 'object') return null;
  const doc = /** @type {{ fields?: Record<string, { stringValue?: string }> }} */ (rawDoc);
  const rawJson = doc.fields?.devicesJson?.stringValue;
  if (typeof rawJson !== 'string' || !rawJson.trim()) return [];

  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  /** @type {Array<{ id: string; kind?: 'fcm'; token?: string; endpoint?: string; keys?: { p256dh: string; auth: string } }>} */
  const subscriptions = [];
  const seenEndpoints = new Set();
  const seenTokens = new Set();

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const entry = /** @type {Record<string, unknown>} */ (item);
    const id = typeof entry.id === 'string' && SAFE_ID_PATTERN.test(entry.id.trim())
      ? entry.id.trim()
      : '';
    if (entry.kind === 'fcm') {
      const token = typeof entry.token === 'string' ? entry.token.trim() : '';
      if (token.length < 20 || token.length > 4096 || seenTokens.has(token)) continue;
      seenTokens.add(token);
      subscriptions.push({ id, kind: 'fcm', token });
      if (subscriptions.length >= 10) break;
      continue;
    }
    const endpoint = typeof entry.endpoint === 'string' ? entry.endpoint.trim() : '';
    const p256dh = typeof entry.p256dh === 'string' ? entry.p256dh.trim() : '';
    const auth = typeof entry.auth === 'string' ? entry.auth.trim() : '';
    if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) continue;
    if (seenEndpoints.has(endpoint)) continue;
    seenEndpoints.add(endpoint);
    subscriptions.push({
      id,
      endpoint,
      keys: { p256dh, auth },
    });
    if (subscriptions.length >= 10) break;
  }

  return subscriptions;
}

/**
 * Formats a Firestore REST 401/403 JSON error safely without exposing full resource paths.
 * @param {Response} res
 * @param {string} label
 */
async function formatFirestorePermissionError(res, label) {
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
    return `Push auth rejected (HTTP 401${fsStatus ? `: ${fsStatus}` : ''}). Please sign out and sign back in.`;
  }
  return `${label} (HTTP 403${fsStatus ? `: ${fsStatus}` : ''}${fsMsg ? ` — ${fsMsg}` : ''}).`;
}

/**
 * Reads recipient push subscriptions via Firestore REST using the caller's verified ID token,
 * so Firestore security rules enforce friend/thread permissions with zero IAM secrets.
 * Prefers the single-document registry (`/users/{uid}/pushTargets/active`) via GET, falling
 * back to the legacy `pushSubscriptions` list query only if the registry doc does not exist yet.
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

  const userDocPrefix =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(databaseId)}` +
    `/documents/users/${encodeURIComponent(targetUid)}`;

  // 1) Fast single-document GET on the authoritative push device registry.
  let registryStatus = 0;
  try {
    const registryRes = await fetchImpl(`${userDocPrefix}/pushTargets/active`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
    registryStatus = registryRes.status;

    if (registryRes.ok) {
      let registryDoc;
      try {
        registryDoc = await registryRes.json();
      } catch {
        return { ok: false, status: 502, subscriptions: [], error: 'Invalid Firestore response.' };
      }
      const subscriptions = parseFirestorePushTargetsDoc(registryDoc) || [];
      return { ok: true, status: 200, subscriptions, source: 'registry' };
    }

    if (registryRes.status === 401 || registryRes.status === 403) {
      return {
        ok: false,
        status: registryRes.status,
        subscriptions: [],
        error: await formatFirestorePermissionError(registryRes, 'Push target denied'),
      };
    }
    // 404 falls through to the legacy pushSubscriptions list query for unmigrated devices.
  } catch {
    return { ok: false, status: 502, subscriptions: [], error: 'Could not reach Firestore.' };
  }

  // 2) Legacy fallback for recipients who haven't opened the updated app yet.
  const baseUrl = `${userDocPrefix}/pushSubscriptions?pageSize=50`;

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
      const baseError = await formatFirestorePermissionError(
        res,
        registryStatus === 404
          ? 'Friend device not synced yet (registry 404, legacy list 403)'
          : 'Push list denied',
      );
      return {
        ok: false,
        status: res.status,
        subscriptions: [],
        error:
          res.status === 403 && registryStatus === 404
            ? `${baseError} Have your friend open the updated app and tap Enable/Turn on.`
            : baseError,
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

  return { ok: true, status: 200, subscriptions, source: 'legacy-list' };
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
          error: `${lookup.error} Single-doc GET: ${singleRes.status} (${sCode}).`,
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
  const fcmServiceAccount = getFirebaseServiceAccount(env);
  const webTargets = lookup.subscriptions.filter((sub) => sub.kind !== 'fcm' && sub.endpoint && sub.keys);
  const fcmTargets = lookup.subscriptions.filter((sub) => sub.kind === 'fcm' && sub.token);
  let sent = 0;
  let failed = 0;
  const expiredSubIds = [];
  let lastFailureStatus = 0;
  let lastFailureHint = '';
  let fcmAccessToken = '';
  if (fcmTargets.length > 0 && fcmServiceAccount) {
    try {
      fcmAccessToken = await fetchFcmAccessToken(fcmServiceAccount, fetchImpl);
    } catch {
      lastFailureHint = 'Could not authenticate FCM push service.';
    }
  }

  await Promise.all([
    ...webTargets.map(async (sub) => {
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
    ...fcmTargets.map(async (sub) => {
      if (!fcmServiceAccount || !fcmAccessToken) return;
      try {
        const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(fcmServiceAccount.projectId)}/messages:send`;
        const fcmRes = await fetchImpl(fcmUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${fcmAccessToken}`,
          },
          body: JSON.stringify(
            buildFcmV1Message(sub.token, sanitized.payload, {
              ttl: sanitized.ttl,
              urgency: sanitized.urgency,
            }),
          ),
          signal: AbortSignal.timeout(10_000),
        });
        if (fcmRes.ok) {
          sent += 1;
          return;
        }
        failed += 1;
        lastFailureStatus = fcmRes.status;
        const errBody = await fcmRes.text().catch(() => '');
        if ((fcmRes.status === 404 || /UNREGISTERED|NOT_FOUND/i.test(errBody)) && sub.id) {
          expiredSubIds.push(sub.id);
          lastFailureHint = 'Android device token expired. Reopen the app to refresh alerts.';
        } else if (!lastFailureHint) {
          lastFailureHint = `FCM returned HTTP ${fcmRes.status}.`;
        }
      } catch {
        failed += 1;
        if (!lastFailureHint) {
          lastFailureHint = 'Could not reach Firebase Cloud Messaging.';
        }
      }
    }),
  ]);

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

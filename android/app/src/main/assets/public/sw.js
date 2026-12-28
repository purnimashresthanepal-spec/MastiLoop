const CACHE_NAME = 'mastiloop-shell-v14';
const INCOMING_CALL_TAG = 'mastiloop-incoming-call';
const INCOMING_CALL_TAG_PREFIX = 'mastiloop-call-';
const MESSAGE_TAG_PREFIX = 'mastiloop-msg-';
const NOTIFICATION_ICON_URL = '/notification-icon-192x192.png';
const NOTIFICATION_BADGE_URL = '/notification-badge-96x96.png';
const CALL_VIBRATE_PATTERN = [900, 350, 900, 350, 900, 350, 900];
const CALL_RE_RING_INTERVAL_MS = 4000;
const CALL_RE_RING_COUNT = 8;
const MESSAGE_VIBRATE_PATTERN = [180, 90, 180];
let activeCallRingToken = 0;
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/brand-logo-mark.png',
  '/notification-icon-192x192.png',
  '/notification-badge-96x96.png',
  '/ringtones/default-waiting.mp3',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/favicon-32x32.png',
];

function sanitizeNotificationIconUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return NOTIFICATION_ICON_URL;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return NOTIFICATION_ICON_URL;
  if (trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return NOTIFICATION_ICON_URL;
}

async function displaySwNotificationSafely(title, fullOptions, fallbackOptions) {
  try {
    await self.registration.showNotification(title, fullOptions);
    return true;
  } catch {
    try {
      await self.registration.showNotification(title, fallbackOptions);
      return true;
    } catch {
      try {
        await self.registration.showNotification(title, {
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getIncomingCallTag(callId) {
  return callId ? `${INCOMING_CALL_TAG_PREFIX}${callId}` : INCOMING_CALL_TAG;
}

function isIncomingCallTag(tag) {
  return tag === INCOMING_CALL_TAG || (typeof tag === 'string' && tag.startsWith(INCOMING_CALL_TAG_PREFIX));
}

function buildIncomingCallNotificationPayload(payload = {}) {
  const callerName =
    typeof payload.callerName === 'string' && payload.callerName.trim()
      ? payload.callerName.trim()
      : 'Someone';
  const mode = payload.mode === 'video' ? 'video' : 'voice';
  const callId = payload.callId || null;
  const tag = getIncomingCallTag(callId);
  const channelId =
    typeof payload.channelId === 'string' && payload.channelId.trim()
      ? payload.channelId.trim()
      : null;
  const isRoomInvite = Boolean(channelId && channelId.startsWith('room:'));
  const openUrl = isRoomInvite
    ? `/?callAction=open&channelId=${encodeURIComponent(channelId)}${callId ? `&callId=${encodeURIComponent(callId)}` : ''}`
    : callId
      ? `/?callAction=open&callId=${encodeURIComponent(callId)}`
      : '/';
  const data = {
    kind: 'call',
    callId,
    channelId,
    mode,
    callerName,
    url: openUrl,
  };
  const body = isRoomInvite
    ? `Room ${mode} call invite — tap to join`
    : `Incoming ${mode} call`;
  const icon = sanitizeNotificationIconUrl(payload.callerPhotoURL);
  const actions = [
    { action: 'decline', title: 'Decline' },
    { action: 'answer', title: isRoomInvite ? 'Join' : 'Answer' },
  ];
  const fullOptions = {
    body,
    icon,
    badge: NOTIFICATION_BADGE_URL,
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    timestamp: Date.now(),
    vibrate: CALL_VIBRATE_PATTERN,
    data,
    actions,
  };
  const fallbackOptions = {
    body,
    icon,
    badge: NOTIFICATION_BADGE_URL,
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    data,
    actions,
  };
  return { title: callerName, fullOptions, fallbackOptions, callId, tag };
}

async function broadcastToWindowClients(message) {
  try {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    windowClients.forEach((client) => {
      try {
        client.postMessage(message);
      } catch {
        // Ignore stale client errors
      }
    });
  } catch {
    // Ignore client broadcast errors
  }
}

async function showIncomingCallOsNotification(payload = {}, options = {}) {
  const { title, fullOptions, fallbackOptions, callId, tag } =
    buildIncomingCallNotificationPayload(payload);
  const ringToken = ++activeCallRingToken;
  const notifyTask = options.notifyClients
    ? broadcastToWindowClients({
        type: 'INCOMING_CALL_PUSH',
        payload: {
          callId,
          channelId: payload.channelId || null,
          mode: payload.mode === 'video' ? 'video' : 'voice',
          callerName: title,
          callerPhotoURL: payload.callerPhotoURL || null,
        },
      })
    : Promise.resolve();
  await Promise.all([notifyTask, displaySwNotificationSafely(title, fullOptions, fallbackOptions)]);

  // Repeat alert chime + vibration in the background while the call is still ringing
  if (!options.repeatRing) return;
  for (let i = 0; i < CALL_RE_RING_COUNT; i += 1) {
    await sleepMs(CALL_RE_RING_INTERVAL_MS);
    if (ringToken !== activeCallRingToken) return;
    try {
      const existing = await self.registration.getNotifications({ tag });
      if (!existing || existing.length === 0) return;
      if (callId && existing.every((n) => n.data && n.data.callId && n.data.callId !== callId)) {
        return;
      }
    } catch {
      return;
    }
    if (ringToken !== activeCallRingToken) return;
    await displaySwNotificationSafely(
      title,
      { ...fullOptions, timestamp: Date.now(), renotify: true },
      fallbackOptions,
    );
  }
}

async function handleCallCancelledOsNotification(payload = {}) {
  activeCallRingToken += 1;
  await Promise.all([
    broadcastToWindowClients({
      type: 'INCOMING_CALL_CANCELLED',
      callId: payload.callId || null,
    }),
    closeIncomingCallOsNotifications(),
  ]);
  const callerName =
    typeof payload.callerName === 'string' && payload.callerName.trim()
      ? payload.callerName.trim()
      : 'Someone';
  const mode = payload.mode === 'video' ? 'video' : 'voice';
  const icon = sanitizeNotificationIconUrl(payload.callerPhotoURL);
  const data = {
    kind: 'missed-call',
    callId: payload.callId || null,
    url: '/?tab=inbox',
  };
  const missedTag = `mastiloop-missed-${payload.callId || 'call'}`;
  await displaySwNotificationSafely(
    callerName,
    {
      body: `Missed ${mode} call`,
      icon,
      badge: NOTIFICATION_BADGE_URL,
      tag: missedTag,
      renotify: true,
      silent: false,
      vibrate: MESSAGE_VIBRATE_PATTERN,
      data,
    },
    {
      body: `Missed ${mode} call`,
      icon,
      badge: NOTIFICATION_BADGE_URL,
      tag: missedTag,
      data,
    },
  );
}

async function closeIncomingCallOsNotifications() {
  activeCallRingToken += 1;
  try {
    const existing = await self.registration.getNotifications();
    existing.forEach((n) => {
      if (isIncomingCallTag(n.tag) || (n.data && n.data.kind === 'call')) {
        n.close();
      }
    });
  } catch {
    // Ignore notification cleanup errors
  }
}

function formatSwMessageBody(payload = {}) {
  const raw = typeof payload.body === 'string' && payload.body.trim()
    ? payload.body.trim()
    : typeof payload.text === 'string' && payload.text.trim()
      ? payload.text.trim()
      : '';
  if (raw) {
    return raw.length > 140 ? `${raw.slice(0, 137)}…` : raw;
  }
  if (payload.isVoiceNote) return 'Sent a voice message';
  if (payload.mediaType === 'video') return 'Sent a video';
  if (payload.mediaType === 'image') return 'Sent a photo';
  return 'Sent you a message on MastiLoop';
}

async function showMessageOsNotification(payload = {}) {
  const senderName =
    typeof payload.senderName === 'string' && payload.senderName.trim()
      ? payload.senderName.trim()
      : 'New message';
  const conversationId =
    typeof payload.conversationId === 'string' && payload.conversationId.trim()
      ? payload.conversationId.trim()
      : null;
  const tag = `${MESSAGE_TAG_PREFIX}${conversationId || 'general'}`;
  const body = formatSwMessageBody(payload);
  const targetUrl = conversationId
    ? `/?conversationId=${encodeURIComponent(conversationId)}`
    : '/?tab=inbox';
  const data = {
    kind: 'message',
    conversationId,
    senderName,
    url: targetUrl,
  };
  const icon = sanitizeNotificationIconUrl(payload.senderPhotoURL);
  const fullOptions = {
    body,
    icon,
    badge: NOTIFICATION_BADGE_URL,
    tag,
    renotify: true,
    silent: false,
    vibrate: MESSAGE_VIBRATE_PATTERN,
    data,
    actions: [{ action: 'open', title: 'Reply' }],
  };
  const fallbackOptions = {
    body,
    icon,
    badge: NOTIFICATION_BADGE_URL,
    tag,
    data,
  };

  await displaySwNotificationSafely(senderName, fullOptions, fallbackOptions);
}

async function closeMessageOsNotifications(conversationId) {
  try {
    const tag =
      typeof conversationId === 'string' && conversationId.trim()
        ? `${MESSAGE_TAG_PREFIX}${conversationId.trim()}`
        : undefined;
    const existing = await self.registration.getNotifications(tag ? { tag } : undefined);
    existing.forEach((n) => {
      if (tag || (n.tag && n.tag.startsWith(MESSAGE_TAG_PREFIX))) {
        n.close();
      }
    });
  } catch {
    // Ignore notification cleanup errors
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SHOW_INCOMING_CALL') {
    event.waitUntil(showIncomingCallOsNotification(data.payload));
    return;
  }
  if (data.type === 'CLOSE_INCOMING_CALL') {
    event.waitUntil(closeIncomingCallOsNotifications());
    return;
  }
  if (data.type === 'SHOW_MESSAGE_NOTIFICATION') {
    event.waitUntil(showMessageOsNotification(data.payload));
    return;
  }
  if (data.type === 'CLOSE_MESSAGE_NOTIFICATIONS') {
    event.waitUntil(closeMessageOsNotifications(data.conversationId));
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      const text = event.data.text();
      payload = { type: 'chat-message', senderName: 'MastiLoop', body: text };
    }
  }
  const type = typeof payload.type === 'string' ? payload.type.toLowerCase() : '';
  if (type === 'call-cancelled') {
    event.waitUntil(handleCallCancelledOsNotification(payload));
    return;
  }
  if (type === 'incoming-call' || payload.mode === 'voice' || payload.mode === 'video') {
    event.waitUntil(
      showIncomingCallOsNotification(payload, { repeatRing: true, notifyClients: true }),
    );
    return;
  }
  if (
    type === 'chat-message' ||
    type === 'message' ||
    type === 'new-message' ||
    payload.conversationId ||
    payload.body ||
    payload.text
  ) {
    event.waitUntil(showMessageOsNotification(payload));
    return;
  }
  if (type === 'activity') {
    const title =
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim().slice(0, 48)
        : 'MastiLoop';
    const body =
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body.trim().slice(0, 140)
        : 'You have a new update on MastiLoop';
    const targetUrl =
      typeof payload.url === 'string' && payload.url.startsWith('/')
        ? payload.url
        : '/';
    const tag =
      typeof payload.tag === 'string' && payload.tag.trim()
        ? payload.tag.trim().slice(0, 64)
        : 'mastiloop-activity';
    const icon = sanitizeNotificationIconUrl(payload.icon);
    const data = { kind: 'activity', url: targetUrl };
    const options = {
      body,
      icon,
      badge: NOTIFICATION_BADGE_URL,
      tag,
      renotify: true,
      silent: false,
      vibrate: MESSAGE_VIBRATE_PATTERN,
      data,
    };
    event.waitUntil(
      displaySwNotificationSafely(title, options, {
        body,
        icon,
        badge: NOTIFICATION_BADGE_URL,
        tag,
        data,
      }),
    );
    return;
  }
  // Always display a visible notification on push so browsers never revoke subscription
  event.waitUntil(
    showMessageOsNotification({
      senderName: payload.title || 'MastiLoop',
      body: 'You have a new notification on MastiLoop',
    }),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const renewAndNotify = async () => {
    try {
      const hasNew = Boolean(event && event.newSubscription);
      if (!hasNew && event?.oldSubscription?.options?.applicationServerKey) {
        await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: event.oldSubscription.options.applicationServerKey,
        });
      }
    } catch {
      // Client will re-subscribe automatically when reopened
    }
    try {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((client) => {
        client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
      });
    } catch {
      // Ignore client notification errors
    }
  };
  event.waitUntil(renewAndNotify());
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = (notification && notification.data) || {};
  const action = event.action || 'open';
  const isCall = data.kind === 'call';
  const isActivity = data.kind === 'activity';
  const isMessage =
    data.kind === 'message' ||
    data.kind === 'missed-call' ||
    (Boolean(data.conversationId) && !data.callId);
  if (isCall) {
    activeCallRingToken += 1;
  }
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const target = windowClients.find((client) => 'focus' in client);
      if (target) {
        return target.focus().then(() => {
          if (isMessage) {
            target.postMessage({
              type: 'NOTIFICATION_OPEN_CONVERSATION',
              conversationId: data.conversationId || null,
            });
            return;
          }
          if (isActivity) {
            target.postMessage({
              type: 'NOTIFICATION_OPEN_URL',
              url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/',
            });
            return;
          }
          target.postMessage({
            type: 'INCOMING_CALL_ACTION',
            action,
            callId: data.callId || null,
            channelId: data.channelId || null,
          });
        });
      }
      if (self.clients.openWindow) {
        if (isMessage) {
          const msgUrl = data.conversationId
            ? `/?conversationId=${encodeURIComponent(data.conversationId)}`
            : '/?tab=inbox';
          return self.clients.openWindow(msgUrl);
        }
        if (isActivity) {
          const activityUrl =
            typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
          return self.clients.openWindow(activityUrl);
        }
        const channelSuffix =
          typeof data.channelId === 'string' && data.channelId.startsWith('room:')
            ? `&channelId=${encodeURIComponent(data.channelId)}`
            : '';
        const query =
          action === 'answer' && (data.callId || channelSuffix)
            ? `/?callAction=answer${data.callId ? `&callId=${encodeURIComponent(data.callId)}` : ''}${channelSuffix}`
            : action === 'decline' && data.callId
              ? `/?callAction=decline&callId=${encodeURIComponent(data.callId)}${channelSuffix}`
              : data.url || '/';
        return self.clients.openWindow(query);
      }
      return undefined;
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never intercept API calls, WebSockets, dev server modules, or cross-origin services.
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ws') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Navigation requests: network-first with cached shell fallback for offline launches.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', clone)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error())),
    );
    return;
  }

  // CSS and JS: network-first so UI style updates always appear immediately.
  if (/\.(?:css|js)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, clone))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error())),
    );
    return;
  }

  // Same-origin audio ringtones: cache-first so incoming call ringtones load instantly even offline/backgrounded.
  if (/\.(?:mp3|wav|ogg)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response && response.status === 200) {
                const clone = response.clone();
                caches
                  .open(CACHE_NAME)
                  .then((cache) => cache.put(request, clone))
                  .catch(() => undefined);
              }
              return response;
            })
            .catch(() => Response.error()),
      ),
    );
    return;
  }

  // Same-origin image/icon/font static assets: stale-while-revalidate.
  if (/\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, clone))
                .catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
  }
});

const CACHE_NAME = 'mastiloop-shell-v4';
const INCOMING_CALL_TAG = 'mastiloop-incoming-call';
const CALL_VIBRATE_PATTERN = [500, 200, 500, 200, 500, 200, 800];
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/brand-logo-mark.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/favicon-32x32.png',
];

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

async function showIncomingCallOsNotification(payload = {}) {
  const callerName =
    typeof payload.callerName === 'string' && payload.callerName.trim()
      ? payload.callerName.trim()
      : 'Someone';
  const mode = payload.mode === 'video' ? 'video' : 'voice';
  const title = `${callerName} is calling…`;
  const options = {
    body: `Incoming ${mode} call on MastiLoop`,
    icon: payload.callerPhotoURL || '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
    tag: INCOMING_CALL_TAG,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: CALL_VIBRATE_PATTERN,
    data: {
      callId: payload.callId || null,
      channelId: payload.channelId || null,
      mode,
      callerName,
      url: '/',
    },
    actions: [
      { action: 'answer', title: 'Answer' },
      { action: 'decline', title: 'Decline' },
    ],
  };

  try {
    await self.registration.showNotification(title, options);
  } catch {
    // Fallback without actions if browser rejects options
    try {
      await self.registration.showNotification(title, {
        body: options.body,
        icon: options.icon,
        badge: options.badge,
        tag: INCOMING_CALL_TAG,
        requireInteraction: true,
      });
    } catch {
      // Notifications unavailable
    }
  }
}

async function closeIncomingCallOsNotifications() {
  try {
    const existing = await self.registration.getNotifications({ tag: INCOMING_CALL_TAG });
    existing.forEach((n) => n.close());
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
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { callerName: event.data.text() };
    }
  }
  if (payload.type === 'incoming-call' || payload.mode === 'voice' || payload.mode === 'video') {
    event.waitUntil(showIncomingCallOsNotification(payload));
  }
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = (notification && notification.data) || {};
  const action = event.action || 'open';
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const target = windowClients.find((client) => 'focus' in client);
      if (target) {
        return target.focus().then(() => {
          target.postMessage({
            type: 'INCOMING_CALL_ACTION',
            action,
            callId: data.callId || null,
            channelId: data.channelId || null,
          });
        });
      }
      if (self.clients.openWindow) {
        const query =
          action === 'answer' && data.callId
            ? `/?callAction=answer&callId=${encodeURIComponent(data.callId)}`
            : action === 'decline' && data.callId
              ? `/?callAction=decline&callId=${encodeURIComponent(data.callId)}`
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

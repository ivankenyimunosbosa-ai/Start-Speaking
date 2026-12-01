const offlineCache = 'start-speaking-public-v1';
const offlinePage = '/sin-conexion.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(offlineCache).then((cache) => cache.add(offlinePage)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith('start-speaking-public-') && key !== offlineCache)
    .map((key) => caches.delete(key)))));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(offlinePage)) || Response.error()));
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let message;
  try { message = event.data.json(); } catch { return; }
  if (!message || typeof message.title !== 'string' || typeof message.body !== 'string') return;
  const url = typeof message.url === 'string' && message.url.startsWith('/aviso?') ? message.url : '/app';
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    tag: message.id,
    data: { url },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/app', self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
    const active = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (active) {
      await active.navigate(url.href);
      return active.focus();
    }
    return self.clients.openWindow(url.href);
  }));
});

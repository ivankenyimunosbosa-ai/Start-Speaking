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

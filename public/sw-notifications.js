// ─── Asistente HYS — Handlers de Notificaciones y Push para el SW de VitePWA ───
// Importado automáticamente por el Service Worker unificado (Workbox) vía importScripts.

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification.data?.url ?? '/';
  let fullUrl = self.location.origin + '/';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin === self.location.origin) {
      fullUrl = parsed.href;
    }
  } catch {
    // fallback seguro al origen propio
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(fullUrl);
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(fullUrl);
      }
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Asistente HYS', body: event.data.text() };
  }

  const options = {
    body: payload.body ?? '',
    icon: payload.icon ?? '/apple-touch-icon.png',
    badge: '/favicon-32.png',
    tag: payload.tag ?? 'hys-push',
    data: { url: payload.url ?? '/' },
    requireInteraction: payload.urgent ?? false,
  };

  event.waitUntil(
    self.registration.showNotification(payload.title ?? 'Asistente HYS', options)
  );
});

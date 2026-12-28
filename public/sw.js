// ─── Asistente HYS Service Worker ───────────────────────────────────────────
// Cache-first para assets estáticos, network-first para APIs y datos dinámicos.
// Maneja clics en notificaciones nativas para abrir la ruta correcta.

const CACHE_NAME = 'hys-v2';

// Assets que se precargan al instalar el SW
const PRECACHE_URLS = [
    '/',
    '/manifest.json',
    '/logo.png',
    '/og-image.png',
    '/apple-touch-icon.png',
    '/favicon-32.png',
];

// ── Install: precachear los assets clave ─────────────────────────────────────
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
    );
    self.skipWaiting();
});

// ── Activate: limpiar cachés viejos ─────────────────────────────────────────
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

// ── Fetch: estrategia según tipo de recurso ──────────────────────────────────
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // No interceptar peticiones a APIs, Firebase ni Mercado Pago
    if (
        url.pathname.startsWith('/api/') ||
        url.hostname.includes('firebasedatabase') ||
        url.hostname.includes('firestore') ||
        url.hostname.includes('mercadopago') ||
        url.hostname.includes('resend') ||
        request.method !== 'GET'
    ) {
        return; // dejar pasar sin caché
    }

    // Para peticiones de navegación (HTML) — network-first
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((res) => {
                    const clone = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                    return res;
                })
                .catch(() => caches.match('/'))
        );
        return;
    }

    // Para assets (JS, CSS, imágenes) — cache-first
    event.respondWith(
        caches.match(request).then((cached) => {
            if (cached) return cached;

            return fetch(request).then((res) => {
                if (res.ok) {
                    const clone = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                }
                return res;
            });
        })
    );
});

// ── Notification Click: abre la app en la ruta correcta ─────────────────────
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
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            // Si la app ya está abierta, enfocarla y navegar
            for (const client of clientList) {
                if ('focus' in client) {
                    client.focus();
                    if ('navigate' in client) client.navigate(fullUrl);
                    return;
                }
            }
            // Si no está abierta, abrirla
            if (clients.openWindow) {
                return clients.openWindow(fullUrl);
            }
        })
    );
});

// ── Push: para futuras notificaciones del servidor ───────────────────────────
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let payload;
    try { payload = event.data.json(); }
    catch { payload = { title: 'Asistente HYS', body: event.data.text() }; }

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

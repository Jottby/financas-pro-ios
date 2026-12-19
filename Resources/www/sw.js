// ==========================================================================
// SERVICE WORKER — Cache completo para funcionamento 100% offline (PWA)
// ==========================================================================

const CACHE_NAME = 'financas-pro-v1';

const APP_ASSETS = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/favicon.svg',
    './assets/icon-192.png',
    './assets/icon-512.png',
    './css/main.css',
    './css/tokens.css',
    './css/base.css',
    './css/layout.css',
    './css/components.css',
    './css/context-meter.css',
    './css/shiny-text.css',
    './js/app.js',
    './js/config.js',
    './js/utils.js',
    './js/storage.js',
    './js/state.js',
    './js/icons.js',
    './js/charts.js',
    './js/context-meter.js',
    './js/shiny-text.js',
    './js/ui.js',
    './js/export.js',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then(cache => cache.addAll(APP_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches
            .keys()
            .then(keys =>
                Promise.all(
                    keys
                        .filter(key => key !== CACHE_NAME)
                        .map(oldKey => caches.delete(oldKey))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.match(request).then(cachedResponse => {
            if (cachedResponse) {
                // Atualiza cache em segundo plano quando houver rede
                fetch(request)
                    .then(networkResponse => {
                        if (networkResponse && networkResponse.ok) {
                            caches.open(CACHE_NAME).then(cache => cache.put(request, networkResponse.clone()));
                        }
                    })
                    .catch(() => {});
                return cachedResponse;
            }

            return fetch(request)
                .then(networkResponse => {
                    if (networkResponse && networkResponse.ok) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(() => {
                    if (request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                    return new Response('Offline', { status: 503, statusText: 'Offline' });
                });
        })
    );
});

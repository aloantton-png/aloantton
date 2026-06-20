/**
 * sw.js — Service Worker for LIEV PWA
 * Cache-first for app shell, network-first for data.
 */

const CACHE_NAME = 'liev-v6';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/css/tokens.css',
  '/css/base.css',
  '/css/components.css',
  '/css/animations.css',
  '/js/app.js',
  '/js/core/db.js',
  '/js/core/state.js',
  '/js/core/seed.js',
  '/js/services/distribution.js',
  '/js/services/liev-index.js',
  '/js/services/notifications.js',
  '/js/services/sounds.js',
  '/js/services/drive.js',
  '/js/screens/onboarding.js',
  '/js/screens/dashboard.js',
  '/js/screens/movements.js',
  '/js/screens/treasury.js',
  '/js/screens/calendar.js',
  '/js/screens/debts.js',
  '/js/screens/goals.js',
  '/js/screens/analysis.js',
  '/js/screens/settings.js',
  '/js/ui/components.js',
  '/js/ui/privacy.js',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_ASSETS.filter(u => !u.startsWith('http'))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;

  // Skip non-GET
  if (request.method !== 'GET') return;

  // Skip chrome-extension and other non-http
  if (!request.url.startsWith('http')) return;

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        // Cache successful responses for shell assets
        if (response.ok && SHELL_ASSETS.some(a => request.url.endsWith(a) || request.url === a)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      }).catch(() => {
        // Offline fallback for navigation
        if (request.mode === 'navigate') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

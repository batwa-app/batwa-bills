// Keeps a copy of the site on the device so it opens offline. It never sees or stores bill numbers.
// `npm run build` fills in the list and the version, so a changed file always means a new version.
const VERSION = '2c4de60984b3';
const FILES = [
  '/app.js',
  '/billers.js',
  '/extension-bridge.js',
  '/extension/',
  '/fonts/SourceSerif4-latin.woff2',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg',
  '/icons/maskable-512.png',
  '/',
  '/main.js',
  '/manifest.webmanifest',
  '/privacy/',
  '/store.js',
  '/styles.css',
  '/ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(caches.match(url.pathname).then((saved) => saved ?? fetch(event.request)));
});

/* Offline cache for the hosted version. Bump CACHE when files change. */
const CACHE = 'ignisx-1.0.0';
const FILES = [
  './',
  'css/base.css',
  'css/cockpit.css',
  'css/screens.css',
  'fonts/dmsans.woff',
  'fonts/inter-400.woff',
  'fonts/inter-500.woff',
  'fonts/inter-600.woff',
  'fonts/inter-num-200.woff',
  'fonts/inter-num-300.woff',
  'fonts/montserrat.woff',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'index.html',
  'js/app.js',
  'js/car-art.js',
  'js/core.js',
  'js/gauge.js',
  'js/gps.js',
  'js/media.js',
  'js/obd.js',
  'js/platform.js',
  'js/screens/apps.js',
  'js/screens/cockpit.js',
  'js/screens/connectivity.js',
  'js/screens/music.js',
  'js/screens/navigation.js',
  'js/screens/personalise.js',
  'js/screens/settings.js',
  'js/screens/vehicle.js',
  'js/screens/weather.js',
  'js/sound.js',
  'js/theme.js',
  'js/weather.js',
  'manifest.webmanifest'
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
/* Only our own files are cached. Weather, maps and place names always go to the network. */
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request)
    .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
});

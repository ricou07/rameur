// Cache des fichiers de l'appli : réseau d'abord, cache en secours (hors ligne).
const CACHE = 'rameur-v14';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon.svg',
  'js/app.js', 'js/ble.js', 'js/ftms.js', 'js/session.js', 'js/strava.js', 'js/tcx.js',
  'js/workouts.js', 'js/guide.js', 'js/coach.js', 'js/voice.js', 'js/metronome.js', 'js/hr.js', 'js/figure.js',
  'js/power.js', 'js/powertest.js', 'js/profiles.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});

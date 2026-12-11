// Offline support: cache the app shell so MINDSTRONG opens without a connection.
// BUILD_ID is replaced at deploy time, so each release gets a fresh cache.
const CACHE = 'mindstrong-__BUILD_ID__';
const ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest', './version.json',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './js/app.js', './js/state.js', './js/controllers.js',
  './js/core/models.js', './js/core/baseline.js', './js/core/adaptive.js', './js/core/catalog.js',
  './js/core/sessions.js', './js/core/preferences.js',
  './js/audio/engine.js', './js/audio/synth-worklet.js',
  './js/sensors/ppg-dsp.js', './js/sensors/camera-pulse.js', './js/sensors/motion.js',
  './js/ui/components.js', './js/ui/camera-slot.js', './js/ui/pulse-widget.js', './js/ui/onboarding.js',
  './js/ui/home.js', './js/ui/heart.js', './js/ui/sound.js', './js/ui/calibration.js',
  './js/ui/progress.js', './js/ui/settings.js', './js/ui/session.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first (so updates arrive), falling back to the cache when offline.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});

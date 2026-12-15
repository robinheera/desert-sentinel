/* Desert Sentinel service worker.
   1. Receives free alert notifications through OneSignal.
   2. Keeps a copy of the website, its latest alerts, the map library and the fonts, so the app
      still opens with a weak signal or none (the satellite photos themselves need the internet). */
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {
  // OneSignal not reachable: the app still works, just without notifications.
}

var CACHE = 'desert-sentinel-v4';
var FILES = ['./', 'index.html', 'assets/style.css', 'assets/app.js', 'assets/i18n.js', 'assets/globe.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'data/alerts.geojson', 'data/checks.json', 'data/overlays.json', 'pipeline/config.json'];
// files from other sites that the pages use: the map library (a fixed version) and the fonts
var OTHER_SITES = ['https://unpkg.com/leaflet@1.9.4/', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

self.addEventListener('install', function (event) {
  // one file that can't be fetched doesn't stop the others from being saved
  event.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(FILES.map(function (f) { return c.add(f).catch(function () {}); }));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('desert-sentinel-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }));
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = req.url;

  // The map library and fonts: the saved copy at once, refreshed in the background.
  if (OTHER_SITES.some(function (site) { return url.indexOf(site) === 0; })) {
    var fresh = fetch(req).then(function (res) {
      if (!res.ok && res.type !== 'opaque') return res;
      var copy = res.clone();
      return caches.open(CACHE).then(function (c) { return c.put(req, copy); })
        .then(function () { return res; }, function () { return res; });
    });
    event.waitUntil(fresh.catch(function () {}));
    event.respondWith(caches.match(req).then(function (hit) { return hit || fresh; }));
    return;
  }

  // The website's own files: network first, so updates show at once; the saved copy when offline.
  if (new URL(url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});

/* Desert Sentinel service worker.
   1. Receives free alert notifications through OneSignal.
   2. Keeps a copy of the website, its latest alerts, the map library, the fonts and the pictures of our areas, so
      the app still opens with a weak signal or none. Only the sharp photos of the whole region need the internet. */
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {
  // OneSignal not reachable: the app still works, just without notifications.
}

var CACHE = 'desert-sentinel-v8';
// the ?v= number is the same as in index.html
var FILES = ['./', 'index.html', 'assets/style.css?v=25', 'assets/app.js?v=25', 'assets/i18n.js?v=25', 'assets/globe.js?v=25', 'assets/hero.js?v=25',
  'assets/leaflet/leaflet.js', 'assets/leaflet/leaflet.css', 'assets/fonts/readex-latin.woff2', 'assets/fonts/plex-latin-400.woff2',
  'assets/fonts/plex-latin-500.woff2', 'assets/fonts/plex-latin-600.woff2', 'assets/fonts/readex-arabic.woff2',
  'assets/fonts/plex-arabic-400.woff2', 'assets/fonts/plex-arabic-600.woff2',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'data/alerts.geojson', 'data/checks.json', 'data/overlays.json', 'pipeline/config.json'];
// larger files: saved a little later, so they never hold up a new version
var LARGE = ['assets/liwa.webp', 'data/madinat-zayed-outskirts-after.webp', 'data/madinat-zayed-outskirts-before.webp',
  'data/liwa-edge-after.webp', 'data/liwa-edge-before.webp', 'data/history.geojson'];
var WAIT = 3000;       // milliseconds to wait for a weak signal before using the saved copy
var weakUntil = 0;     // until when the signal counts as weak

// Files this version has already saved stay. One that can't be fetched doesn't stop the others from being saved.
function save(files, how) {
  return caches.open(CACHE).then(function (c) {
    return Promise.all(files.map(function (f) {
      return c.match(f).then(function (hit) { return hit || c.add(new Request(f, { cache: how })); }).catch(function () {});
    }));
  });
}
self.addEventListener('install', function (event) {
  var saved = save(FILES, 'reload');   // straight from the server, so these files belong together
  event.waitUntil(saved);
  saved.then(function () { return save(LARGE, 'default'); });
  self.skipWaiting();
});

// Remove the copies of earlier versions. An open page of the last version can still write to its copy for a moment
// after this one takes over, so it is looked at again each time a page opens.
function tidy() {
  return caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('desert-sentinel-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  });
}
self.addEventListener('activate', function (event) { event.waitUntil(tidy()); });

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = req.url;

  // Only the website's own files: from the internet, so updates show at once, and the saved copy when there is no signal.
  // With a weak signal, wait at most 3 seconds for the first file, then use the saved copy for everything in the
  // next half minute. The newer files still finish loading in the background, for the next time.
  if (new URL(url).origin !== self.location.origin) return;
  // The demo video and the pitch deck aren't part of the app: always from the internet, never saved on the device.
  if (/\/(docs|pitch)\//.test(new URL(url).pathname)) return;
  var fromNet = fetch(req).then(function (res) {
    if (res.status === 200) { var copy = res.clone(); caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {}); }
    return res;
  });
  event.waitUntil(fromNet.catch(function () {}));
  if (req.mode === 'navigate') event.waitUntil(tidy().then(function () { return save(LARGE, 'default'); }));
  event.respondWith(caches.match(req).then(function (hit) {
    if (!hit && req.mode === 'navigate') return caches.match('index.html');
    return hit;
  }).then(function (saved) {
    if (!saved) return fromNet;
    return new Promise(function (resolve) {
      // a file the app asks for fresh (an alert that isn't here yet) is worth a longer wait
      var wait = req.mode !== 'navigate' && req.cache === 'no-cache' ? 12000 : Date.now() < weakUntil ? 0 : WAIT;
      var timer = setTimeout(function () { weakUntil = Date.now() + 30000; resolve(saved); }, wait);
      fromNet.then(function (res) { clearTimeout(timer); resolve(res.status >= 500 ? saved : res); },
        function () { clearTimeout(timer); resolve(saved); });
    });
  }));
});

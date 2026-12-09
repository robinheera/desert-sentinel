/* Desert Sentinel service worker.
   1. Receives free alert notifications through OneSignal.
   2. Keeps a copy of the website so the app still opens with a weak signal. */
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {
  // OneSignal not reachable: the app still works, just without notifications.
}

var CACHE = 'desert-sentinel-v3';
var FILES = ['./', 'index.html', 'assets/style.css', 'assets/app.js', 'assets/i18n.js', 'assets/globe.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).catch(function () {}));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('desert-sentinel-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }));
});

// Network first for the website's own files, so updates show at once; cached copy when offline.
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});

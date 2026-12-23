/* Desert Sentinel service worker.
   1. Receives free alert notifications through OneSignal.
   2. Keeps a copy of the website, its latest alerts, the map library and the fonts, so the app
      still opens with a weak signal or none (the satellite photos themselves need the internet). */
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {
  // OneSignal not reachable: the app still works, just without notifications.
}

var CACHE = 'desert-sentinel-v7';
// the ?v= number is the same as in index.html
var FILES = ['./', 'index.html', 'assets/style.css?v=24', 'assets/app.js?v=24', 'assets/i18n.js?v=24', 'assets/globe.js?v=24',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'data/alerts.geojson', 'data/checks.json', 'data/overlays.json', 'pipeline/config.json'];
var WAIT = 3000;       // milliseconds to wait for a weak signal before using the saved copy
var weakUntil = 0;     // until when the signal counts as weak
// files from other sites that the pages use: the map library (a fixed version) and the fonts
var OTHER_SITES = ['https://unpkg.com/leaflet@1.9.4/', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

self.addEventListener('install', function (event) {
  // one file that can't be fetched doesn't stop the others from being saved
  event.waitUntil(caches.open(CACHE).then(function (c) {
    // straight from the server, so the saved files belong together. Files this version has already saved stay.
    return Promise.all(FILES.map(function (f) {
      return c.match(f).then(function (hit) { return hit || c.add(new Request(f, { cache: 'reload' })); }).catch(function () {});
    }));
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

  // The website's own files: from the internet, so updates show at once, and the saved copy when there is no signal.
  // With a weak signal, wait at most 3 seconds for the first file, then use the saved copy for everything in the
  // next half minute. The newer files still finish loading in the background, for the next time.
  if (new URL(url).origin !== self.location.origin) return;
  var fromNet = fetch(req).then(function (res) {
    if (res.status === 200) { var copy = res.clone(); caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {}); }
    return res;
  });
  event.waitUntil(fromNet.catch(function () {}));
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

/* Desert Sentinel's opening picture: from orbit down to the newest alert.
   The Earth turns to Al Dhafra and the satellite passes over (globe.js). Then the view drops onto a real Sentinel-2
   picture of one of our areas, the satellite's strip runs down it, and a ring appears on every place where the
   ground changed. It plays once a visit; "Watch it again" plays it again. With "reduce motion" on, or without the
   globe, the finished picture shows at once. app.js gives it the picture and the places. */
(function () {
  'use strict';
  var KEY = 'ds-descent';                          // played already on this visit
  var ORBIT = 2500, DIVE = 1200, SCAN = 1500;      // ms: the globe, the drop, the strip

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // o: { box, plane, img, rings, canvas, pin, lon, lat, near(x, y, pixels per km), done(on), failed() }
  function create(o) {
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var globe = null, pic = null, state = '', timers = [], waiting = false, entered = false;

    function played() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
    function setState(s) {
      state = s;
      o.box.className = o.box.className.replace(/\s*\bis-\w+/g, '') + ' is-' + s;
      if (o.done) o.done(s === 'done');
    }
    function later(f, ms) { timers.push(setTimeout(f, ms)); }
    function stopTimers() { timers.forEach(clearTimeout); timers = []; }
    function loaded() { return !!pic && o.img.complete && o.img.naturalWidth > 0; }

    // The picture covers the box, moved so that the newest alert stays in view. Beside the words the box fades into
    // the night, so there the picture may start further in, if the alert is near its edge.
    function layout() {
      if (!pic) return;
      var w = o.box.clientWidth, h = o.box.clientHeight, f = pic.focus || { x: 0.5, y: 0.5 };
      if (!w || !h) return;
      var beside = w < window.innerWidth * 0.9, rtl = document.documentElement.dir === 'rtl', slack = beside ? w * 0.24 : 0;
      var pw = Math.max(w, h * pic.ratio) * (beside ? 1.1 : 1), ph = pw / pic.ratio;
      var left = clamp(w * (beside ? (rtl ? 0.2 : 0.36) : 0.4) - f.x * pw, w - pw - (rtl ? slack : 0), rtl ? 0 : slack), top = clamp(h * 0.3 - f.y * ph, h - ph, 0);
      o.plane.style.width = pw.toFixed(1) + 'px';
      o.plane.style.height = ph.toFixed(1) + 'px';
      o.plane.style.left = left.toFixed(1) + 'px';
      o.plane.style.top = top.toFixed(1) + 'px';
      if (o.near) o.near(left + f.x * pw, top + f.y * ph, pw / pic.km);
    }

    function orbit() {
      if (!globe) return false;
      setState('orbit');
      globe.again();
      later(function () { waiting = true; drop(); }, ORBIT);
      return true;
    }
    // onto the desert, as soon as the picture is here
    function drop() {
      if (!waiting || !loaded()) return;
      waiting = false;
      layout();
      var at = globe ? globe.at() : [o.box.clientWidth / 2, o.box.clientHeight / 2];
      o.canvas.style.transformOrigin = at[0].toFixed(1) + 'px ' + at[1].toFixed(1) + 'px';
      o.plane.style.transformOrigin = (at[0] - parseFloat(o.plane.style.left)).toFixed(1) + 'px ' + (at[1] - parseFloat(o.plane.style.top)).toFixed(1) + 'px';
      setState('drop');
      later(function () { if (globe) globe.hold(); setState('scan'); }, DIVE);
      later(finish, DIVE + SCAN + 350);
    }
    function finish() {
      stopTimers();
      waiting = false;
      if (globe) globe.hold();
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      setState('done');
      layout();
    }
    function makeGlobe() {
      if (globe || !window.DSGlobe) return;
      try {
        globe = window.DSGlobe.create({ box: o.box, canvas: o.canvas, pin: o.pin, lon: o.lon, lat: o.lat, size: 0.44, turn: 2000, pass: 1900, orbit: 9000 });
      } catch (e) { globe = null; }
    }

    o.img.addEventListener('load', function () {
      if (state === 'done' || state === '') { layout(); if (entered && (reduced || played())) finish(); }
      drop();
    });
    o.img.addEventListener('error', function () { if (o.failed) o.failed(); });   // no picture: the globe stays
    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(o.box);
    else window.addEventListener('resize', layout);

    return {
      // the home page is on screen: play it once, or show the finished picture
      enter: function () {
        if (globe) globe.refresh();
        if (entered) { layout(); return; }
        entered = true;
        if (reduced || played()) { if (loaded()) finish(); else { makeGlobe(); setState('orbit'); if (!globe) finish(); } return; }
        makeGlobe();
        if (!orbit()) finish();
      },
      // p: { url, ratio, km, focus: {x, y}, rings: html }, or null without a picture (then the globe stays)
      show: function (p) {
        pic = p;
        if (!p) return;
        o.rings.innerHTML = p.rings;
        if (o.img.getAttribute('src') !== p.url) o.img.src = p.url;
        layout();
        if (entered && state !== 'done' && loaded() && (reduced || played()) && !timers.length) finish();
        drop();
      },
      again: function () {
        if (reduced) return;
        stopTimers();
        waiting = false;
        makeGlobe();
        if (!orbit()) finish();
      },
      refresh: function () { layout(); if (globe) globe.refresh(); },
      canPlay: function () { return !reduced; }
    };
  }

  window.DSHero = { create: create };
})();

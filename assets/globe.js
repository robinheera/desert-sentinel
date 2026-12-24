/* Desert Sentinel's Earth: a turning globe of dots that shows where the satellite watch happens, with a satellite
   passing over. It opens the home page (hero.js then drops down to the desert) and heads "How it works".
   This file only draws. */
(function () {
  'use strict';

  var RAD = Math.PI / 180, TAU = Math.PI * 2;
  var STEP = 1.6;                        // degrees between dots
  var ORBIT_K = 1.24;                    // orbit radius, globe = 1 (higher than real, so it shows)
  var BEAM = 0.45;                       // the camera beam shows within this angle (radians) of the pass
  var VIEW_LON = -24, VIEW_LAT = 5;      // view centre: south-west of the target, so the orbit shows as a ring
  var LAND = '#e7c08a', HOME = '#fff0d2', PIN = '#ff3fb0';

  // Which dots are land, one bit for each dot of the grid below, from the south pole up.
  // Worked out once from Natural Earth's 1:110m land outlines (public domain, world-atlas package).
  var DOTS = 16258, LAND_BITS = '////3///8/f/H//w/z/wj/7/f/A/9P//P+D/wP///wfw/AD///8/AEAxwP///38AAMEA/P/7/z8AAIABAOff//8BAACAAAAAP/7/AQAAABAAAAAG4LkAAAAAgAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAPAAAAAAAAAAAAAAAAAAAAAAAADgAQAAAAAAAAAAAAAAwAAAAAAAAHgAAAAAAAAAAAAAAACAAQAAAAAA4AMAAAAAAAAAAAAAAARAAAAAAAAA8AAAAAAAAAAAAAAAAAiAAAAAAAAAwA8AAAAAAAAAAAAAAAAAwAAAAAAAAMAfAAAAAAAAAAAAAAAABQADAAAAAAAA/gEAAAAAAAAAAAAAAPABAAAAAAAAAIB/AAAAAAAAAAAAAAAA8AMgAAAAAAAAAPwPAAAAAB4AAAAAAPDBfwAAAAAAAAAAAP8DAAAAAD8AAAAAAPD3fwAAAAAAAAAAAP4PAAAAAP4AAAAAAMD//wMAAAAAAAAAAOD/AQAAAOA/AAAAAAD4//8BAAAAAAAAAADw/wEAAADwPwAAAAAA+P//AQAAAAAAAAAAwP8HAAAAwP8BAAAAAID//x8AAAAAAAAAAAD4/wEAAADw/2AAAAAA4P//BwAAAAAAAAAAAPj/DwAAAPD/YAAAAADA//8DAAAAAAAAAAAA8P8/AAAA4P+DAwAAAAD8/x8AAAAAAAAAAAAA//8DAAAA/H9wAAAAAAD8/wEAAAAAAAAAAADA//8BAAAA//94AAAAAAD8/wEAAAAAAAAAAADg//8DAAAA/v9jAAAAAADwjwEAAAAAAAAAAADg//8PAAAA+P8PAwAAAAAAPQwAAAAAAAAAAAAA////AAAAgP//AAAAAAAAgEcAAAAAAAAAAAAA8P//HwAAAPD/HwAAAAAAAAAAAAAAAAAAAAAAAPz//w8AAAD4/wcAAAAAAJAAQGAAAAAAAAAAAAD+//8PAAAA/P8DAAAAAMABAD8AAAAAAAAAAAAA////HwAAAPz/BwAAAAAgAEB+AAAAAAAAAAAAAP7//w8AAAD4/w8AAAAAMEAAfgQAAAAAAAAAAAD4//8PAAAA+P8/AAAAAOA4c38AAAAAAAAAAAAA8P//BwAAAOD//wEAAADA8AwGAAAAAAAAAAAAAID//wMAAACA//8PAAAAAOMHAAAAAAAAAAAAAAAA/v8PAAAAAP7/fwAAAAAGHwgAAAAAAAAAAAAAAPD/HwAAAAD4//8HAAAALHAAAAAAAAAAAAAAAADA/z8AAAAG/P//HwAAAGzAAAAAAAAAAAAAAAAAgP8HAAAA/v///z8AAAZAACEAAAAAAAAAAAAAAKD/BwAAAP////9/AAAEAABwAAAAAAAAAAAAAABI9gMAAID/////fwCAABAACAAAAAAAAAAAAAAAAg8AAADg/////xkAYADAAQIAAAAAAAAAAAAA4AAAAAAA/v///z8AAA6APgAAAAAAAAAAAAAAwA8AAAAA8P///38eAHAA/AEBAAAAAAAAAAAAQD8AAAAAwP/////8AOAB+AMCAAAAAAAAAAAA8A8AAAAAgP/////8A+AH/AECAAAAAAAIAAAAfAxgAAAAwP///z//A/gDfwIAAAAAAAAAAACAB4MAAAAA+P////N/gH/4BwAAAAAAAAAAAAA+oAEAAADg////7/+B//f/AAAAAAAAAAAAAD4AAAAAAOD////n/+D///8DAAAAAAAAAADAHwAAAAAA8P////7h/////wAAAAAAAAAAgP4AAgAAAID////98/////8DAAAAAAAAAID/AQIAAAAA//////3/////AQAAAAAAAADg/zMAAAAA4P//////////DwAAAAAAAADA//8BAAAAgP+Pwf//////HwAAAAAAAADg//8BAAAAwP8A4P//////gwEAAAAAAID//z8AAAAA/AdE///////HPAAAAAAAgP//PwAAAADiA6j//////zEGAAAAAAD4//8HAAAA8IDs//j////DIAAAAAAA8P//DwAAAPAQ5P/8////OxAAAAAAAP7//wMAAIAf5pnn/////wAAAAAAAPz//wMAAMCPfeD8/////xgAAAAAwP//fwEAAOD3w/P/////IwAAAADA////AgAA+P/1+f////8AAAAAAPz//+YAAPD/////////AQAAAAD+//8QAAD4////////PwAAAAD8//8/AADs////////FwAAAID///wDAND+//////8/CAAAwP///gEAKP7//////4ABQAD+//EDAECc///////AAUCA/x98AACE+/////8HBoCD/x9cAADg+f////+DAPj//8CAAID3/////x8D/v9/HBgAcP//////P/D//2Y4CPD//////9f//8dwMOD2/////+f//zkfAP5/////4/9BjR+AD+7//x8OuB5/AAP8/z8A4HH4AQD4fwYAyI8fAAh/AQAgww8AwEMAgO4PAMIAAMB/GAAAANiHAAEA/AMAANAAAAAAAAAAAAA=';

  // ---------------- small helpers ----------------
  function vec(lon, lat) {
    var l = lon * RAD, f = lat * RAD, c = Math.cos(f);
    return [c * Math.cos(l), c * Math.sin(l), Math.sin(f)];
  }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function wrap(d) { return ((d % 360) + 540) % 360 - 180; }
  function easeOut(u) { return 1 - Math.pow(1 - u, 3); }
  function easeInOut(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function heading(lon, lat, az) {
    // unit vector along the ground at (lon, lat), pointing az degrees clockwise from north
    var l = lon * RAD, f = lat * RAD, a = az * RAD;
    var e = [-Math.sin(l), Math.cos(l), 0];
    var n = [-Math.sin(f) * Math.cos(l), -Math.sin(f) * Math.sin(l), Math.cos(f)];
    var ca = Math.cos(a), sa = Math.sin(a);
    return [ca * n[0] + sa * e[0], ca * n[1] + sa * e[1], ca * n[2] + sa * e[2]];
  }

  // ---------------- dot grid: rows of latitude, evenly spaced along each row ----------------
  function makeGrid() {
    var rows = Math.round(180 / STEP), d = 180 / rows, lat = [], lon = [];
    for (var i = 0; i < rows; i++) {
      var la = -90 + (i + 0.5) * d, n = Math.max(1, Math.round(360 * Math.cos(la * RAD) / d));
      for (var j = 0; j < n; j++) { lat.push(la); lon.push(-180 + (j + 0.5) * 360 / n); }
    }
    return { lat: lat, lon: lon, n: lat.length };
  }

  function landMask(n) {
    var s = window.atob(LAND_BITS), bits = new Uint8Array(n);
    if (n !== DOTS) return bits;
    for (var i = 0; i < n; i++) bits[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
    return bits;
  }

  // ---------------- the globe ----------------
  // o: { box, canvas, pin, lon, lat } and, if wanted, size (of the globe, 1 = the box's shorter side is its radius),
  // turn, pass and orbit (ms: the first turn, the first pass over the pin, and one round of the satellite)
  function create(o) {
    var canvas = o.canvas, box = o.box, TURN = o.turn || 3400, PASS_AT = o.pass || 5000, ORBIT_MS = o.orbit || 16000;
    var ctx = canvas && canvas.getContext && canvas.getContext('2d');
    if (!ctx || typeof Path2D === 'undefined' || !window.requestAnimationFrame) return null;

    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var base = document.createElement('canvas'), bctx = base.getContext('2d');
    var grid = makeGrid();
    var target = vec(o.lon, o.lat);
    var start = performance.now();

    // satellite orbit: a sun-synchronous style pass over the target, heading south-south-west like Sentinel-2
    var orbitU = target, orbitV = heading(o.lon, o.lat, 194);
    function orbitPoint(th) {
      var c = Math.cos(th), s = Math.sin(th);
      return [ORBIT_K * (c * orbitU[0] + s * orbitV[0]), ORBIT_K * (c * orbitU[1] + s * orbitV[1]), ORBIT_K * (c * orbitU[2] + s * orbitV[2])];
    }
    var closest = 0, best = -2;
    for (var k = 0; k < 720; k++) {
      var th = k / 720 * TAU, p = orbitPoint(th), d = dot3(p, target);
      if (d > best) { best = d; closest = th; }
    }

    // graticule every 30°, kept as lists of points
    var lines = [];
    (function () {
      var la, lo, pts;
      for (la = -60; la <= 60; la += 30) {
        pts = [];
        for (lo = -180; lo <= 180; lo += 5) pts.push(vec(lo, la));
        lines.push(pts);
      }
      for (lo = -180; lo < 180; lo += 30) {
        pts = [];
        for (la = -84; la <= 84; la += 4) pts.push(vec(lo, la));
        lines.push(pts);
      }
    })();

    var W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 0, dotR = 1;
    var ex = [0, 1, 0], ey = [0, 0, 1], ez = [1, 0, 0];
    var dots = null;
    var view = { lon: o.lon + VIEW_LON - 100, lat: VIEW_LAT - 6 };
    var move = reduced ? null : { from: { lon: view.lon, lat: view.lat }, t0: start, dur: TURN, ease: easeOut };
    if (reduced) view = home(start);
    var dragging = false, last = null;
    var held = false, running = !document.hidden, inView = true, raf = 0, lastDraw = 0, dirty = true;
    var pinW = 0, pinH = 0, pinShown = null;

    function home(now) {
      var s = (now - start) / 1000;
      return {
        lon: o.lon + VIEW_LON + (reduced ? 0 : 10 * Math.sin(TAU * s / 40)),
        lat: VIEW_LAT + (reduced ? 0 : 2.5 * Math.sin(TAU * s / 57))
      };
    }
    function currentView(now) {
      if (dragging) return view;
      if (move) {
        if (now < move.t0) return view;
        var h = home(now), u = Math.min(1, (now - move.t0) / move.dur), e = move.ease(u);
        view = { lon: move.from.lon + wrap(h.lon - move.from.lon) * e, lat: move.from.lat + (h.lat - move.from.lat) * e };
        if (u >= 1) move = null;
        return view;
      }
      if (!reduced) view = home(now);
      return view;
    }
    function setBasis(v) {
      var l = v.lon * RAD, f = v.lat * RAD, sl = Math.sin(l), cl = Math.cos(l), sf = Math.sin(f), cf = Math.cos(f);
      ex = [-sl, cl, 0];
      ey = [-sf * cl, -sf * sl, cf];
      ez = [cf * cl, cf * sl, sf];
    }
    function proj(p) {
      var x = dot3(p, ex), y = dot3(p, ey);
      return { X: cx + R * x, Y: cy - R * y, x: x, y: y, z: dot3(p, ez) };
    }

    // ---------- sizes ----------
    var sizeKey = '';
    function layout() {
      var w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return false;
      var rtl = document.documentElement.dir === 'rtl', narrow = w < 440;
      var d = Math.min(2, window.devicePixelRatio || 1), key = [w, h, d, rtl].join();
      if (key !== sizeKey) {                        // resizing a canvas wipes it, so only when the size changed
        sizeKey = key;
        dpr = d; W = w; H = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        R = Math.min(w, h) * (o.size || 0.4);
        cx = w / 2 + (narrow ? 0 : (rtl ? -1 : 1) * w * (o.shift || 0));
        cy = h * 0.5;
        dotR = Math.max(0.8, Math.min(1.6, STEP * RAD * R * 0.27));
        paintBase();
      }
      measure();
      dirty = true;
      return true;
    }
    function measure() {
      if (o.pin) { pinW = o.pin.offsetWidth; pinH = o.pin.offsetHeight; }
    }
    function paintBase() {
      base.width = canvas.width; base.height = canvas.height;
      var b = bctx, g, i;
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.clearRect(0, 0, W, H);
      // stars, always in the same places
      var seed = 20261209;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      var count = Math.round(W * H / 2400);
      b.fillStyle = '#ffffff';
      for (i = 0; i < count; i++) {
        var x = rnd() * W, y = rnd() * H, s = 0.5 + rnd() * 0.9, a = 0.12 + rnd() * 0.5;
        if (Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) < R * 1.08) continue;
        b.globalAlpha = a;
        b.fillRect(x, y, s, s);
      }
      b.globalAlpha = 1;
      // soft glow around the Earth
      g = b.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.34);
      g.addColorStop(0, 'rgba(79,179,176,0.32)');
      g.addColorStop(0.35, 'rgba(79,179,176,0.10)');
      g.addColorStop(1, 'rgba(79,179,176,0)');
      b.fillStyle = g;
      b.beginPath(); b.arc(cx, cy, R * 1.34, 0, TAU); b.fill();
      // the sea, lit from the top left
      g = b.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.08, cx, cy, R);
      g.addColorStop(0, '#185259');
      g.addColorStop(0.6, '#0c2e33');
      g.addColorStop(1, '#061719');
      b.fillStyle = g;
      b.beginPath(); b.arc(cx, cy, R, 0, TAU); b.fill();
      b.lineWidth = 1.2;
      b.strokeStyle = 'rgba(143,208,202,0.45)';
      b.stroke();
    }

    // ---------- land dots ----------
    function setDots(bits) {
      var n = 0, i, j = 0;
      for (i = 0; i < bits.length; i++) n += bits[i];
      var X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), near = new Uint8Array(n);
      var cosNear = Math.cos(3.2 * RAD);
      for (i = 0; i < bits.length; i++) {
        if (!bits[i]) continue;
        var v = vec(grid.lon[i], grid.lat[i]);
        X[j] = v[0]; Y[j] = v[1]; Z[j] = v[2];
        near[j] = dot3(v, target) > cosNear ? 1 : 0;
        j++;
      }
      dots = { X: X, Y: Y, Z: Z, near: near, n: n };
    }

    // ---------- drawing ----------
    function drawGrid() {
      ctx.beginPath();
      for (var l = 0; l < lines.length; l++) {
        var pts = lines[l], pen = false;
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i], z = dot3(p, ez);
          if (z > 0) {
            var X = cx + R * dot3(p, ex), Y = cy - R * dot3(p, ey);
            if (pen) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
            pen = true;
          } else {
            pen = false;
          }
        }
      }
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(143,208,202,0.13)';
      ctx.stroke();
    }
    function drawLand() {
      var NB = 6, paths = [], i, nearPath = new Path2D();
      for (i = 0; i < NB; i++) paths.push(new Path2D());
      var X = dots.X, Y = dots.Y, Z = dots.Z, near = dots.near, n = dots.n;
      var e0 = ex[0], e1 = ex[1], e2 = ex[2], f0 = ey[0], f1 = ey[1], f2 = ey[2], g0 = ez[0], g1 = ez[1], g2 = ez[2];
      for (i = 0; i < n; i++) {
        var z = X[i] * g0 + Y[i] * g1 + Z[i] * g2;
        if (z <= 0.03) continue;
        var sx = cx + R * (X[i] * e0 + Y[i] * e1 + Z[i] * e2);
        var sy = cy - R * (X[i] * f0 + Y[i] * f1 + Z[i] * f2);
        var s = dotR * (0.5 + 0.5 * z), path;
        if (near[i]) { path = nearPath; s *= 1.3; } else path = paths[Math.min(NB - 1, (z * NB) | 0)];
        path.moveTo(sx + s, sy);
        path.arc(sx, sy, s, 0, TAU);
      }
      ctx.fillStyle = LAND;
      for (i = 0; i < NB; i++) {
        ctx.globalAlpha = 0.25 + 0.75 * (i + 0.5) / NB;
        ctx.fill(paths[i]);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = HOME;
      ctx.fill(nearPath);
    }
    function satAngle(now) {
      if (reduced) return closest - 0.55;
      return closest + TAU * (now - start - PASS_AT) / ORBIT_MS;
    }
    function drawOrbit(now) {
      var front = new Path2D(), back = new Path2D(), prev = null, N = 160;
      for (var k = 0; k <= N; k++) {
        var q = proj(orbitPoint(k / N * TAU));
        if (prev) {
          var mx = (prev.x + q.x) / 2, my = (prev.y + q.y) / 2, mz = (prev.z + q.z) / 2;
          if (!(mz < 0 && mx * mx + my * my < 1)) {
            var path = mz >= 0 ? front : back;
            path.moveTo(prev.X, prev.Y);
            path.lineTo(q.X, q.Y);
          }
        }
        prev = q;
      }
      ctx.setLineDash([3, 5]);
      ctx.lineDashOffset = reduced ? 0 : -((now - start) / 90) % 8;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(143,208,202,0.22)';
      ctx.stroke(back);
      ctx.strokeStyle = 'rgba(143,208,202,0.62)';
      ctx.stroke(front);
      ctx.setLineDash([]);
    }
    function drawMarker(m, now, beam) {
      if (m.z <= 0) return;
      var t = (now - start) / 1000, k, f;
      ctx.lineWidth = 1.5;
      if (reduced) {
        ctx.beginPath(); ctx.arc(m.X, m.Y, 13, 0, TAU);
        ctx.strokeStyle = 'rgba(255,63,176,0.55)'; ctx.stroke();
      } else {
        for (k = 0; k < 2; k++) {
          f = (t / 2.4 + k * 0.5) % 1;
          ctx.beginPath(); ctx.arc(m.X, m.Y, 5 + 21 * f, 0, TAU);
          ctx.strokeStyle = 'rgba(255,63,176,' + (0.75 * (1 - f)).toFixed(3) + ')';
          ctx.stroke();
        }
      }
      if (beam > 0) {
        ctx.beginPath(); ctx.arc(m.X, m.Y, 11, 0, TAU);
        ctx.fillStyle = 'rgba(255,236,190,' + (0.28 * beam).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.beginPath(); ctx.arc(m.X, m.Y, 4.3, 0, TAU);
      ctx.fillStyle = PIN; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    function satellite(th, m) {
      var s = proj(orbitPoint(th));
      var hidden = s.z < 0 && s.x * s.x + s.y * s.y < 1;        // behind the Earth
      var dth = Math.abs(wrap((th - closest) / RAD)) * RAD;       // how far from the pass over the target
      return { s: s, th: th, hidden: hidden, beam: !hidden && m.z > 0 && dth < BEAM ? 1 - dth / BEAM : 0 };
    }
    function drawBeam(sat, m) {
      if (!sat.beam) return;
      var s = sat.s, dx = m.X - s.X, dy = m.Y - s.Y, L = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / L * 10, ny = dx / L * 10;
      var g = ctx.createLinearGradient(s.X, s.Y, m.X, m.Y);
      g.addColorStop(0, 'rgba(255,236,190,' + (0.8 * sat.beam).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,236,190,' + (0.16 * sat.beam).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(s.X, s.Y); ctx.lineTo(m.X + nx, m.Y + ny); ctx.lineTo(m.X - nx, m.Y - ny); ctx.closePath();
      ctx.fill();
    }
    function drawSatellite(sat) {
      if (sat.hidden) return;
      var s = sat.s, ahead = proj(orbitPoint(sat.th + 0.02));
      ctx.save();
      ctx.translate(s.X, s.Y);
      ctx.rotate(Math.atan2(ahead.Y - s.Y, ahead.X - s.X));
      var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 13);
      glow.addColorStop(0, 'rgba(232,251,249,0.5)');
      glow.addColorStop(1, 'rgba(232,251,249,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8fd0ca';                     // solar panels
      ctx.fillRect(-2.3, -10.5, 4.6, 6.6);
      ctx.fillRect(-2.3, 3.9, 4.6, 6.6);
      ctx.fillStyle = '#f4f1ea';                     // body
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    }
    function placePin(m) {
      if (!o.pin) return;
      var show = m.z > 0.12;
      if (show !== pinShown) { o.pin.style.opacity = show ? '1' : '0'; pinShown = show; }
      if (!show) return;
      var x = m.X - 13 - pinW;                     // left of the pin: the satellite passes on the other side
      if (x < 6) x = m.X + 13;
      var y = Math.max(4, m.Y - pinH / 2);
      o.pin.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
    function draw(now) {
      setBasis(currentView(now));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(base, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGrid();
      drawLand();
      drawOrbit(now);
      var m = proj(target), sat = satellite(satAngle(now), m);
      drawBeam(sat, m);
      drawMarker(m, now, sat.beam);
      drawSatellite(sat);
      placePin(m);
    }

    // ---------- animation loop ----------
    function animating() {
      return !reduced || dragging || !!move;
    }
    function frame(now) {
      raf = 0;
      if (!running || !inView || !W) return;
      var anim = animating();
      if (dirty || dragging || (anim && now - lastDraw >= 32)) {
        draw(now);
        lastDraw = now;
        dirty = false;
      }
      if (anim) raf = window.requestAnimationFrame(frame);
    }
    function kick() {
      if (!raf && running && inView) raf = window.requestAnimationFrame(frame);
    }
    function stop() {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    }
    function setRunning() {
      running = !document.hidden && !held;
      if (running && inView) { dirty = true; kick(); } else stop();
    }
    document.addEventListener('visibilitychange', setRunning);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        inView = entries[entries.length - 1].isIntersecting;
        if (inView && running) { dirty = true; kick(); } else stop();
      }).observe(canvas);
    }
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { if (layout()) kick(); }).observe(box);
    } else {
      window.addEventListener('resize', function () { if (layout()) kick(); });
    }

    // ---------- turn the globe by hand ----------
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      move = null;
      last = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      canvas.classList.add('dragging');
      kick();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging || !R) return;
      var k = 0.9 / (R * RAD), dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      view = {
        lon: view.lon - dx * k,
        lat: Math.max(-65, Math.min(65, view.lat + (e.pointerType === 'mouse' ? dy * k : 0)))
      };
      dirty = true;
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      canvas.classList.remove('dragging');
      // after a short pause, turn back to Al Dhafra
      if (!reduced) move = { from: { lon: view.lon, lat: view.lat }, t0: performance.now() + 2500, dur: 1800, ease: easeInOut };
      kick();
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('lostpointercapture', endDrag);

    setDots(landMask(grid.n));
    layout();
    kick();

    return {
      // call after the language or the size of the box changes
      refresh: function () { if (layout()) kick(); },
      // where the pin is now, in the box
      at: function () { setBasis(currentView(performance.now())); var m = proj(target); return [m.X, m.Y]; },
      // stop drawing while something else covers the globe, and start again from the first turn
      hold: function () { held = true; setRunning(); },
      again: function () {
        held = false;
        start = performance.now();
        view = { lon: o.lon + VIEW_LON - 100, lat: VIEW_LAT - 6 };
        if (reduced) view = home(start); else move = { from: { lon: view.lon, lat: view.lat }, t0: start, dur: TURN, ease: easeOut };
        setRunning();
      }
    };
  }

  window.DSGlobe = { create: create };
})();

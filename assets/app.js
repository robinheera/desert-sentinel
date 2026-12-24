/* Desert Sentinel website: pages, language, alert map, reports. */
(function () {
  'use strict';

  // ---------------- settings: fill these in ----------------
  var CONFIG = {
    WHATSAPP_NUMBER: '',       // team WhatsApp in international format, digits only, e.g. 9715XXXXXXXX
    REPORT_FORM_URL: 'https://forms.cloud.microsoft/r/GMkRuJnsJk',       // the team's report form (any form link works)
    ONESIGNAL_APP_ID: '81b433cb-94d4-4728-a0cc-7136024d6bb4',      // free app notifications: App ID from onesignal.com (see README)
    ZONES: ['Madinat Zayed outskirts', 'Liwa edge'],
    GOV_LINE: '800555',                 // Abu Dhabi Government Contact Centre: the "Call" button in an alert's box
    CHECK_DAY: 3,                       // the automatic satellite check runs on Wednesdays (.github/workflows/weekly-check.yml)
    EXAMPLE: '23.67410,53.62998',       // "Show me an example" on the map opens this alert, and the home page shows its pictures
    KINDS: ['23.67950,53.77034', '23.62275,53.64523', '23.67410,53.62998'],   // a picture of dumped waste, digging and vehicle tracks, for "How it works"
    PATROL_FROM: [23.656, 53.711]       // routes are planned from the middle of Madinat Zayed, or from the visitor's own location
  };
  // ----------------------------------------------------------

  var T = window.I18N;
  var lang = 'en';
  try {
    lang = localStorage.getItem('ds-lang') ||
      ((navigator.language || '').toLowerCase().indexOf('ar') === 0 ? 'ar' : 'en');
  } catch (e) { lang = 'en'; }
  if (!T[lang]) lang = 'en';

  function t(key, vars) {
    var s = (T[lang] && T[lang][key]) || T.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace('{' + k + '}', function () { return vars[k]; }); });
    return s;
  }
  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function zoneName(z) { return (T[lang] && T[lang]['zone.' + z]) || z || ''; }
  function typeKey(p) { return p.class_name || 'unclassified'; }
  // "2025-09-01 to 2025-11-30", with the word between the dates in the page's language
  function periodHtml(v) {
    return String(v || '-').split(' to ').map(function (d) { return '<bdi dir="ltr">' + esc(d) + '</bdi>'; }).join(' ' + esc(t('pop.to')) + ' ');
  }
  function typeName(k) { return t('type.' + k); }
  function $(id) { return document.getElementById(id); }
  // a sentence with numbers in it, as HTML: fill('list.sum', { n: '<b>63</b>' })
  function fill(key, parts) {
    var s = esc(t(key));
    Object.keys(parts).forEach(function (k) { s = s.replace('{' + k + '}', function () { return parts[k]; }); });
    return s;
  }
  function big(id, v) { return '<b id="' + id + '">' + esc(v) + '</b>'; }
  function comma() { return lang === 'ar' ? '، ' : ', '; }
  function lowFirst(v) { return lang === 'en' ? v.charAt(0).toLowerCase() + v.slice(1) : v; }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function isoDay(ms) { return new Date(ms).toISOString().slice(0, 10); }
  // "2026-12-21" as "21 Dec 2026", "21 Dec" (short) or "Mon 21 Dec" (week), in the page's language
  function dayName(d, form) {
    var o = { day: 'numeric', month: 'short', timeZone: 'UTC' };
    if (form === 'week') o.weekday = 'short'; else if (form !== 'short') o.year = 'numeric';
    return new Date(d + 'T12:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', o).replace(',', '');
  }
  // One of the website's own files. While the copy saved on this device is being replaced a request can get lost,
  // so one that fails is asked for once more.
  function getFile(url, opts) {
    return fetch(url, opts).catch(function () {
      return new Promise(function (go) { setTimeout(go, 1500); }).then(function () { return fetch(url, opts); });
    });
  }

  // ---------------- data ----------------
  var features = [];
  var dataLoaded = false;
  var loadFailed = false;       // the alerts file could not be fetched (no signal): say so instead of "no alerts"
  var lastCheck = '';           // date of the last automatic satellite check (written by pipeline/run_detection.py)
  // Two views. Everyone gets the public view: the alerts with the team's published checks. The inspector view adds the
  // Real / False alarm buttons and the team's tools. It is turned on for one device (in About, or with #inspector at the
  // end of the link) and stays on there, so a bar on every page says so and turns it off again.
  var INSPECTOR_KEY = 'ds-inspector';
  function readInspector() {
    try { return localStorage.getItem(INSPECTOR_KEY) === '1'; } catch (e) { return false; }
  }
  var inspector = readInspector();
  var VERDICT_KEY = 'desertSentinelVerdicts';
  var verdicts = readStored(VERDICT_KEY, {});
  function saveVerdicts() { try { localStorage.setItem(VERDICT_KEY, JSON.stringify(verdicts)); } catch (e) {} }
  function idOf(p) { return Number(p.lat).toFixed(5) + ',' + Number(p.lon).toFixed(5); }
  function conf(p) { return Math.round((Number(p.confidence) || 0) * 100); }
  function level(p) { var c = conf(p); return c >= 60 ? 'high' : c >= 30 ? 'mid' : 'low'; }

  var pastAlerts = [];          // look-back results (data/history.geojson)
  var view = 'latest';          // 'latest' or 'history'
  var LABEL_KEY = 'desertSentinelLabels';
  var labels = readStored(LABEL_KEY, {});     // alert id -> 0 dump, 1 digging, 2 tracks, 3 not damage
  function saveLabels() { try { localStorage.setItem(LABEL_KEY, JSON.stringify(labels)); } catch (e) {} }
  // Works the team thinks are permitted (a power line, a road, a building plot): an extra mark on a Real check
  var PERMIT_KEY = 'desertSentinelPermits';
  var permits = readStored(PERMIT_KEY, {});   // alert id -> 1, marked on this device
  function savePermits() { try { localStorage.setItem(PERMIT_KEY, JSON.stringify(permits)); } catch (e) {} }
  // Checks saved by another tab of this website are read again before each change and when that tab
  // saves, so a save here never wipes them. Without storage, the copy in memory is the only one, so keep it.
  var canStore = (function () {
    try { localStorage.setItem('ds-test', '1'); localStorage.removeItem('ds-test'); return true; } catch (e) { return false; }
  })();
  function readStored(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
    } catch (e) { return fallback; }
  }
  function reloadLocalChecks() {
    if (!canStore) return;
    verdicts = readStored(VERDICT_KEY, verdicts);
    labels = readStored(LABEL_KEY, labels);
    permits = readStored(PERMIT_KEY, permits);
  }
  var CLASS_KEYS = ['dump', 'digging', 'tracks', 'natural sand'];
  // Team checks published in data/checks.json, so everyone sees them. A check made on this
  // device replaces the published one for that alert ('' means "cleared on this device").
  var pubVerdicts = {}, pubLabels = {}, pubPermits = {};
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function verdictOf(id) { return hasOwn(verdicts, id) ? (verdicts[id] || '') : (pubVerdicts[id] || ''); }
  function labelOf(id) {
    var l = hasOwn(verdicts, id) ? labels[id] : pubLabels[id];
    if (l === 0 || l === 1 || l === 2 || l === 3) return l;
    return verdictOf(id) === 'false' ? 3 : undefined;
  }
  function setChecks(data) {
    pubVerdicts = {}; pubLabels = {}; pubPermits = {};
    var list = data && data.checks && typeof data.checks === 'object' ? data.checks : {};
    Object.keys(list).forEach(function (id) {
      var c = list[id] || {};
      if (!/^-?\d+\.\d{5},-?\d+\.\d{5}$/.test(id) || (c.verdict !== 'real' && c.verdict !== 'false')) return;
      pubVerdicts[id] = c.verdict;
      var k = CLASS_KEYS.indexOf(c.type);
      if (c.verdict === 'real' && k >= 0 && k <= 2) pubLabels[id] = k;
      if (c.verdict === 'real' && c.permitted === true) pubPermits[id] = true;
    });
    renderStats();
    if (map) renderAlerts(false);
  }
  function labelName(k) { return k === 3 ? t('type.notdamage') : typeName(CLASS_KEYS[k]); }
  // The type an alert shows: the team's own once it has checked it, otherwise the AI's
  function shownType(p) {
    var id = idOf(p), v = verdictOf(id), lab = labelOf(id), k = typeKey(p);
    if (v === 'false') return k === 'natural sand' ? k : 'notdamage';
    if (v === 'real' && (lab === 0 || lab === 1 || lab === 2)) return CLASS_KEYS[lab];
    return k;
  }
  // ---- probably permitted works, and "Only places worth a visit" ----
  function markedPermit(id) {
    return verdictOf(id) === 'real' && !!(hasOwn(verdicts, id) ? permits[id] : pubPermits[id]);
  }
  // Permit maps: areas and lines where work is allowed. data/permitted.geojson is the shared one (empty until an
  // authority gives us its map). In inspector mode a GeoJSON or KML file can also be loaded: it stays on that device.
  var permitAreas = [], permitLayer = null;
  function ringHas(ring, x, y) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function polyHas(rings, x, y) {   // a hole is not inside
    return !!rings.length && ringHas(rings[0], x, y) && !rings.slice(1).some(function (r) { return ringHas(r, x, y); });
  }
  function lineDist(line, x, y) {   // metres from a point to a line
    var kx = 111320 * Math.cos(y * Math.PI / 180), ky = 110574, best = Infinity;
    for (var i = 1; i < line.length; i++) {
      var ax = (line[i - 1][0] - x) * kx, ay = (line[i - 1][1] - y) * ky, dx = (line[i][0] - x) * kx - ax, dy = (line[i][1] - y) * ky - ay;
      var len2 = dx * dx + dy * dy, s = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      best = Math.min(best, Math.sqrt(Math.pow(ax + s * dx, 2) + Math.pow(ay + s * dy, 2)));
    }
    return best;
  }
  function readPermits(data) {
    var out = [];
    (data && Array.isArray(data.features) ? data.features : []).forEach(function (f) {
      var g = f && f.geometry, pr = (f && f.properties) || {};
      if (!g || !Array.isArray(g.coordinates) || !g.coordinates.length) return;
      var a = { name: String(pr.name || pr.Name || pr.title || ''), polys: [], lines: [], m: Number(pr.buffer_m) || 60, shape: { type: 'Feature', geometry: g, properties: {} } };
      if (g.type === 'Polygon') a.polys = [g.coordinates];
      else if (g.type === 'MultiPolygon') a.polys = g.coordinates;
      else if (g.type === 'LineString') a.lines = [g.coordinates];
      else if (g.type === 'MultiLineString') a.lines = g.coordinates;
      if (a.polys.length || a.lines.length) out.push(a);
    });
    return out;
  }
  function kmlToGeo(text) {   // the areas and lines of a Google Earth file
    var doc = new DOMParser().parseFromString(text, 'text/xml'), out = [];
    function all(el, tag) { return Array.prototype.slice.call(el.getElementsByTagNameNS('*', tag)); }
    function coords(el) {
      var c = el && all(el, 'coordinates')[0];
      return (c ? c.textContent : '').trim().split(/\s+/).map(function (q) { return q.split(',').slice(0, 2).map(Number); })
        .filter(function (q) { return q.length === 2 && isFinite(q[0]) && isFinite(q[1]); });
    }
    all(doc, 'Placemark').forEach(function (pm) {
      var n = all(pm, 'name')[0], props = { name: n ? n.textContent.trim() : '' };
      all(pm, 'Polygon').forEach(function (pg) {
        var rings = [coords(all(pg, 'outerBoundaryIs')[0])].concat(all(pg, 'innerBoundaryIs').map(coords)).filter(function (r) { return r.length > 2; });
        if (rings.length) out.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: rings } });
      });
      all(pm, 'LineString').forEach(function (ls) {
        var line = coords(ls);
        if (line.length > 1) out.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: line } });
      });
    });
    return { type: 'FeatureCollection', features: out };
  }
  // The permitted area an alert is in, or null
  function permitArea(p) {
    var x = Number(p.lon), y = Number(p.lat);
    for (var i = 0; i < permitAreas.length; i++) {
      var a = permitAreas[i];
      if (a.polys.some(function (r) { return polyHas(r, x, y); }) || a.lines.some(function (l) { return lineDist(l, x, y) <= a.m; })) return a;
    }
    return null;
  }
  function permitted(p) {
    var id = idOf(p);
    return verdictOf(id) !== 'false' && (markedPermit(id) || !!permitArea(p));
  }
  // What an inspector should look at: not a false alarm, not moving sand, and not probably permitted
  function worthVisit(p) {
    var v = verdictOf(idOf(p));
    return v !== 'false' && !(!v && typeKey(p) === 'natural sand') && !permitted(p);
  }
  function visitOnly() { return $('visitOnly').checked && view === 'latest'; }
  function setPermits(data) {
    permitAreas = readPermits(data);
    renderStats();
    if (map) { drawPermits(); renderAlerts(false); }
  }
  function drawPermits() {
    if (!map) return;
    if (!permitLayer) permitLayer = L.layerGroup().addTo(map);
    permitLayer.clearLayers();
    permitAreas.forEach(function (a) {
      L.geoJSON(a.shape, { interactive: false, style: { color: '#8e24aa', weight: a.lines.length ? 4 : 2, opacity: 0.7, dashArray: '6 5', fillOpacity: 0.08 } }).addTo(permitLayer);
    });
  }

  // ---- ground covered by a list of alerts. Some alerts overlap (two checks found the same place), so ground under
  // more than one outline is counted once: overlapping outlines are measured on a 5 m grid. ----
  var CELL = 5, KX = 111320 * Math.cos(23.4 * Math.PI / 180), KY = 110574;
  function outlineOf(f) {
    var g = f.geometry || {};
    return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  }
  function boxOf(polys) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    polys.forEach(function (rings) {
      (rings[0] || []).forEach(function (c) { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; });
    });
    return b;
  }
  function cellsOf(f) {
    if (f._cells) return f._cells;
    var out = [];
    outlineOf(f).forEach(function (rings) {
      var b = boxOf([rings]);
      for (var i = Math.floor(b[0] * KX / CELL); i <= b[2] * KX / CELL; i++) {
        for (var j = Math.floor(b[1] * KY / CELL); j <= b[3] * KY / CELL; j++) {
          if (polyHas(rings, (i + 0.5) * CELL / KX, (j + 0.5) * CELL / KY)) out.push(i + ':' + j);
        }
      }
    });
    f._cells = out;
    return out;
  }
  function groundArea(list) {
    var boxes = list.map(function (f) { return boxOf(outlineOf(f)); }), twice = {}, sum = 0, part = 0, all = 0, uniq = 0, seen = {};
    boxes.forEach(function (a, i) {
      for (var j = i + 1; j < boxes.length; j++) {
        var b = boxes[j];
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) twice[i] = twice[j] = true;
      }
    });
    list.forEach(function (f, i) {
      var m2 = Number(f.properties.area_m2) || 0;
      if (!twice[i]) { sum += m2; return; }
      part += m2;
      cellsOf(f).forEach(function (k) { all++; if (!seen[k]) { seen[k] = true; uniq++; } });
    });
    return sum + (all ? part * uniq / all : part);
  }

  // An alert the team hasn't checked that the AI thinks is only moving sand: drawn faint
  function aiSand(p) { return !verdictOf(idOf(p)) && typeKey(p) === 'natural sand'; }
  // The five kinds of pin: real damage, new (not checked yet), probably permitted, false alarm, and what the AI calls sand
  function kindOf(p) {
    var v = verdictOf(idOf(p));
    if (permitted(p)) return 'permit';
    return v || (aiSand(p) ? 'sand' : 'new');
  }
  var KIND_TEXT = { real: 'f.real', 'new': 'pop.notChecked', permit: 'f.permit', 'false': 'f.false', sand: 'legend.sand' };
  var KIND_COLOR = { real: '#e0008b', 'new': '#00b3c4', permit: '#7a4be0', 'false': '#77868a', sand: '#5b6c71' };
  // "Confirmed", "False alarm", or for an alert the team hasn't checked: "AI check" (or "Not checked yet" without an AI type)
  function statusText(p) {
    var v = verdictOf(idOf(p));
    if (permitted(p)) return t('f.permit');
    if (v) return t(v === 'real' ? 'f.real' : 'f.false');
    return t(typeKey(p) === 'unclassified' ? 'pop.notChecked' : 'list.ai');
  }
  function stamp(p) { var k = kindOf(p); return '<span class="st ' + k + '"><i class="pin ' + k + '"></i>' + esc(t(KIND_TEXT[k])) + '</span>'; }
  function cleanFeatures(data) {
    return (data && Array.isArray(data.features))
      ? data.features.filter(function (f) { return f && f.geometry && f.properties && f.properties.lat !== undefined; })
      : [];
  }
  function currentSet() { return view === 'history' ? pastAlerts : features; }
  var openFeature = null;       // the alert whose details are open. Past changes can share a spot (and so an id) in different years.
  function findById(id) {
    var list = currentSet();
    if (openFeature && idOf(openFeature.properties) === id && list.indexOf(openFeature) >= 0) return openFeature;
    for (var i = 0; i < list.length; i++) if (idOf(list[i].properties) === id) return list[i];
    return null;
  }

  function setData(data) {
    features = cleanFeatures(data);
    lastCheck = data && /^\d{4}-\d{2}-\d{2}$/.test(String(data.last_check || '')) ? String(data.last_check) : '';
    dataLoaded = true;
    renderStats();
    renderAreas();
    if (map) { fillFilters(); renderAlerts(true); }
    tryFocus();
  }
  function loadAlerts() {
    loadFailed = false;
    dataLoaded = false;
    renderStats();
    if (map) renderAlerts(false);
    getFile('data/alerts.geojson')
      .then(function (r) {
        if (r.ok) return r.json();
        if (r.status === 404) return null;                       // no file yet (before the first check): nothing to show
        throw r.status;                                          // the server has a problem
      })
      .catch(function () { loadFailed = true; return null; })   // no signal, a server problem or a broken file
      .then(setData);
  }
  // An alert's link can be newer than the alerts loaded here: a notification comes a few minutes before the map is
  // updated, and an app can stay open on a phone for days. So ask for the newest file once before giving up.
  var askedFor = '';
  function lookAgain(target) {
    if (askedFor === target) return false;
    askedFor = target;
    fetch('data/alerts.geojson', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (d) { if (d && cleanFeatures(d).length) { loadFailed = false; setData(d); } else tryFocus(); });
    return true;
  }
  var yearsCompared = [], histLoaded = false;
  function setHistory(data) {
    pastAlerts = cleanFeatures(data);
    yearsCompared = (data && Array.isArray(data.years_compared)) ? data.years_compared.map(String) : [];
    histLoaded = true;
    renderStats();
    if (map) { fillFilters(); renderAlerts(view === 'history'); }
    tryFocus();
  }

  // ---------------- watch zones (from pipeline/config.json, the same file the satellite check uses) ----------------
  var watchZones = [];
  var skipAreas = [];           // towns and farm belt inside the zones: not watched (skip_areas in config.json)
  function zoneKm2(b) {
    // area of a latitude/longitude box on the Earth (radius 6,371 km)
    var R = 6371.0088, rad = Math.PI / 180;
    return R * R * Math.abs(b[2] - b[0]) * rad * Math.abs(Math.sin(b[3] * rad) - Math.sin(b[1] * rad));
  }
  function polyKm2(pts) {
    // area of a polygon of [lon, lat] points on the Earth (for a box it gives the same as zoneKm2)
    var R = 6371.0088, rad = Math.PI / 180, s = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      s += (b[0] - a[0]) * rad * (2 + Math.sin(a[1] * rad) + Math.sin(b[1] * rad));
    }
    return Math.abs(s * R * R / 2);
  }
  function watchedKm2(z) {
    // desert actually watched in a zone: the box minus its skip areas
    var skip = skipAreas.reduce(function (s, a) { return a.zone === z.zone ? s + a.km2 : s; }, 0);
    return Math.max(0, zoneKm2(z.bbox) - skip);
  }
  function setZones(cfg) {
    watchZones = (cfg && Array.isArray(cfg.zones) ? cfg.zones : []).filter(function (z) {
      return z && z.zone && Array.isArray(z.bbox) && z.bbox.length === 4 && z.bbox.every(function (v) { return isFinite(Number(v)); });
    }).map(function (z) { return { zone: String(z.zone), bbox: z.bbox.map(Number) }; });
    skipAreas = (cfg && Array.isArray(cfg.skip_areas) ? cfg.skip_areas : []).filter(function (a) {
      return a && a.zone && Array.isArray(a.polygon) && a.polygon.length >= 3 && a.polygon.every(function (p) {
        return Array.isArray(p) && p.length === 2 && isFinite(Number(p[0])) && isFinite(Number(p[1]));
      });
    }).map(function (a) {
      var pts = a.polygon.map(function (p) { return [Number(p[0]), Number(p[1])]; });
      return { zone: String(a.zone), name: String(a.name || ''), pts: pts, km2: polyKm2(pts) };
    });
    renderStats();
    renderAreas();
    renderZones();
  }

  // ---------------- language ----------------
  var langBtn = $('langBtn');
  function applyLang() {
    var html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('mapGuide').dir = html.dir;   // the map area itself stays left-to-right
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    langBtn.textContent = t('lang.switch');
    langBtn.lang = lang === 'ar' ? 'en' : 'ar';
    setTitle();
    $('toolsNote').textContent = '';
    showInspector();
    renderStats();
    renderPinInfo();
    renderAbout();
    renderAreas();
    renderInstall();
    renderPush();
    welcome.title = t('brand');
    welcome.message = t('push.welcome');
    if (!window.L) ['map', 'repMap'].forEach(function (id) { if ($(id).querySelector('.map-fail')) noMapLib(id); });
    if (hero) hero.refresh();
    nameControls();
    if (map) {
      var keepL = leftSel.value, keepR = rightSel.value;
      fillFilters();
      fillCompareSelects(keepL, keepR);
      setCompareLayers();
      renderZones();
      syncRouteSort();
      renderAlerts(false);
      askPhotoDate();
    }
  }
  langBtn.addEventListener('click', function () {
    if (typeof closeSnapView === 'function') closeSnapView(true);
    lang = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('ds-lang', lang); } catch (e) {}
    if (pushOn()) OS.User.addTag('lang', lang);
    applyLang();
  });

  // ---------------- pages ----------------
  var ROUTES = ['home', 'map', 'report', 'alerts', 'how', 'about'];
  var current = '';
  var nav = $('nav'), menuBtn = $('menuBtn');
  function openMenu(on) { nav.classList.toggle('open', on); menuBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  menuBtn.addEventListener('click', function () { openMenu(!nav.classList.contains('open')); });
  document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target) && !menuBtn.contains(e.target)) openMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { openMenu(false); menuBtn.focus(); } });
  // the tab of the page that is already open: back to its top
  $('tabbar').addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-route]') : null;
    if (!a || a.getAttribute('data-route') !== current) return;
    e.preventDefault();
    openMenu(false);
    if (current === 'map') closeDetail();
    window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  });
  function setTitle() {
    document.title = !current || current === 'home' ? t('brand') : t('nav.' + current) + ' · ' + t('brand');
  }
  // #inspector turns the inspector view on for this device; #inspector-off or #public turns it off; #inspector-clear forgets
  // the checks saved here. People type these by hand, so small slips still work: "Inspector off", "inspecter_off", "inspectoroff".
  function inspectorWord() {
    var w = location.hash.slice(1);
    try { w = decodeURIComponent(w); } catch (e) {}
    w = w.toLowerCase().replace(/[^a-z]/g, '');
    if (w === 'public' || w === 'publicview') return 'off';
    if (!/^inspe[ck]?t[eo]r/.test(w)) return '';
    return /clear$/.test(w) ? 'clear' : /(off?|out|exit|stop)$/.test(w) ? 'off' : 'on';
  }
  function route() {
    var word = inspectorWord();
    if (word) {
      if (word === 'clear') clearDeviceChecks();
      setInspector(word !== 'off');
      location.replace('#map');
      return;
    }
    // #map/23.67120,53.65520 opens the map at that alert (links in notifications and shared alerts)
    var parts = (location.hash || '#home').slice(1).split('/');
    var r = parts[0], same;
    if (ROUTES.indexOf(r) < 0) r = 'home';
    if (r === 'map' && parts[1]) {
      try { pendingFocus = decodeURIComponent(parts[1]); } catch (e) { pendingFocus = ''; }
    }
    same = r === current;
    current = r;
    ROUTES.forEach(function (name) { $('page-' + name).classList.toggle('active', name === r); });
    document.querySelectorAll('[data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === r;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    menuBtn.classList.toggle('active', r === 'how' || r === 'about');
    document.body.classList.toggle('on-map', r === 'map');
    openMenu(false);
    if (!same) window.scrollTo(0, 0);
    setTitle();
    if (r === 'home' && hero) hero.enter();
    if (r === 'how') startHowGlobe();
    if (r === 'home' || r === 'how') renderShow();
    if (r === 'map') {
      if (!parts[1] && openFeature) closeDetail(true);   // the phone's Back button, from an alert to the list
      if (!guideSeen() && window.L) $('mapGuide').hidden = false;
      initMap();
      setTimeout(function () { if (map) { map.invalidateSize(); updateClip(); tryFocus(); } showToMap(); }, 60);
    }
    if (r === 'report') { initRepMap(); setTimeout(function () { if (repMap) repMap.invalidateSize(); }, 60); }
  }
  window.addEventListener('hashchange', route);
  function showInspector() {
    $('teamTools').hidden = $('inspBar').hidden = !inspector;
    $('inspToggle').checked = inspector;
    document.querySelectorAll('[data-insp]').forEach(function (b) { b.textContent = t(inspector ? 'insp.off' : 'insp.open'); });
    headHeight();
  }
  // #inspector-clear: forget the checks saved on this device (after they are published in data/checks.json),
  // so this device shows the published checks again instead of its own copy
  function clearDeviceChecks() {
    verdicts = {}; labels = {}; permits = {};
    try { [VERDICT_KEY, LABEL_KEY, PERMIT_KEY].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    renderStats();
  }
  function setInspector(on) {
    inspector = on;
    try { if (on) localStorage.setItem(INSPECTOR_KEY, '1'); else localStorage.removeItem(INSPECTOR_KEY); } catch (e) {}
    showInspector();
    if (map) renderAlerts(false);
  }
  $('inspOff').addEventListener('click', function () { setInspector(false); $('main').focus({ preventScroll: true }); });
  $('inspToggle').addEventListener('change', function () { setInspector(this.checked); });
  document.querySelectorAll('[data-insp]').forEach(function (b) {
    b.addEventListener('click', function () { setInspector(!inspector); openMenu(false); if (inspector) location.hash = '#map'; });
  });
  // the header grows by the inspector bar: the map page fills what is left
  function headHeight() { document.documentElement.style.setProperty('--head', $('siteHeader').offsetHeight + 'px'); if (map) map.invalidateSize(); }
  window.addEventListener('resize', function () { headHeight(); clearTimeout(showTimer); showTimer = setTimeout(renderShow, 200); });
  var showTimer = null;
  // keyboard users can jump past the menu
  $('skipBtn').addEventListener('click', function () { $('main').focus(); });
  window.addEventListener('storage', function (e) {
    if (e.key === INSPECTOR_KEY || e.key === null) {
      // inspector mode turned on or off in another tab
      inspector = readInspector();
      showInspector();
      if (map) renderAlerts(false);
      if (e.key !== null) return;
    }
    if (e.key !== null && e.key !== VERDICT_KEY && e.key !== LABEL_KEY && e.key !== PERMIT_KEY) return;
    reloadLocalChecks();
    renderStats();
    if (map) renderAlerts(false);
  });

  // ---------------- home: the results ----------------
  // one bar for each year, with its number above it
  function yearBars(counts, max) {
    return Object.keys(counts).sort().map(function (y) {
      return '<div><b>' + num(counts[y]) + '</b><i style="--h:' + Math.round(counts[y] / max * 92) + 'px"></i><span>' + esc(y) + '</span></div>';
    }).join('');
  }
  function yearCounts(list) {
    var counts = {};
    yearsCompared.forEach(function (y) { counts[y] = 0; });
    list.forEach(function (f) { var y = f.properties.year; if (y) counts[y] = (counts[y] || 0) + 1; });
    return counts;
  }
  function most(counts) { return Math.max.apply(null, Object.keys(counts).map(function (y) { return counts[y]; }).concat([1])); }
  function renderHistoryNote() {
    $('hYears').hidden = !pastAlerts.length;
    if (!pastAlerts.length) return;
    var first = '', counts = yearCounts(pastAlerts);
    pastAlerts.forEach(function (f) {
      var y = String(f.properties.before_period || '').slice(0, 4);
      if (/^\d{4}$/.test(y) && (!first || y < first)) first = y;
    });
    $('hHistory').textContent = t('stats.history', { y: first || '2019', n: num(pastAlerts.length) });
    $('hBars').innerHTML = yearBars(counts, most(counts));
  }
  function renderChecksNote() {
    var el = $('hChecks'), seen = {}, checked = 0, real = 0;
    features.concat(pastAlerts).forEach(function (f) {
      var id = idOf(f.properties), v = verdictOf(id);
      if (seen[id] || !v) return;
      seen[id] = true; checked++;
      if (v === 'real') real++;
    });
    el.hidden = !checked;
    el.textContent = checked ? t('stats.checks', { c: num(checked), r: num(real), p: Math.round(real / checked * 100) }) : '';
  }
  function alertDate(p) {
    // the day an alert was first seen, or else the end of its 'after' image period
    return String(p.first_seen || String(p.after_period || '').split(' to ').pop() || '');
  }
  function lastSeen() {
    var last = lastCheck;
    features.forEach(function (f) { var d = alertDate(f.properties); if (d > last) last = d; });
    return last;
  }
  // An area people can picture: a football pitch is 105 m x 68 m = 7,140 m²
  function pitchText(m2) {
    var n = (Number(m2) || 0) / 7140;
    if (n < 0.75) return t('pitch.less');
    if (n < 1.5) return t('pitch.one');
    return t('pitch.many', { n: num(n) });
  }
  function renderStats() {
    renderHistoryNote();
    renderChecksNote();
    var km2 = watchZones.reduce(function (s, z) { return s + watchedKm2(z); }, 0);
    var last = lastSeen(), n = features.length, sum = $('sumText');
    $('mapUpdated').textContent = last ? t('globe.last', { d: dayName(last) }) : '';
    $('gKm').textContent = km2 ? num(km2) : '–';
    $('gCheck').textContent = last ? t('globe.last', { d: dayName(last) }) : t('globe.first');
    sum.hidden = !n;
    $('hNote').hidden = !!n;
    if (n) {
      var area = groundArea(features);
      sum.innerHTML = fill(n === 1 ? 'sum.text1' : 'sum.text', { km: big('hWatched', km2 ? num(km2) : '–'), n: big('hAlerts', num(n)) }) + ' ' +
        fill('sum.size', { m: big('hArea', num(area)), p: esc(lowFirst(pitchText(area))) });
    } else {
      // a check that found nothing says so; before the first check there is nothing to show yet
      $('hNote').textContent = t(!dataLoaded ? 'stats.loading' : loadFailed ? 'stats.loadFail' : lastCheck ? 'stats.noneFound' : 'stats.empty');
    }
    renderHero();
    renderShow();
  }

  // ---------------- home: the opening picture (assets/hero.js), with real places on a real picture ----------------
  var hero = null, cardHtml = '', noPicture = false;
  var SAT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l4-4 3 3-4 4zM14 20l4-4 3 3-4 4z" fill="#8fd0ca"/>' +
    '<rect x="9" y="9" width="6" height="6" rx="1.5" transform="rotate(45 12 12)" fill="#f4f1ea"/></svg>';
  function initHero() {
    if (!window.DSHero) { $('hero').classList.add('shown'); return; }
    hero = window.DSHero.create({
      box: $('heroArt'), plane: $('hvPlane'), img: $('hvImg'), rings: $('hvRings'), canvas: $('globe'), pin: $('gPin'), lon: 53.75, lat: 23.4,
      near: placeCard,
      failed: function () { noPicture = true; $('hero').classList.add('shown'); },
      done: function (on) { $('hero').classList.toggle('shown', on || noPicture || (overlaysAsked && !zonePics().length)); $('hvAgain').hidden = !on || !hero.canPlay(); }
    });
    $('hvAgain').addEventListener('click', function () { hero.again(); });
  }
  // the newest alert's card stands beside its ring, joined by a line. On phones it sits under the picture.
  function placeCard(x, y, kmPx) {
    var box = $('gAlertBox'), card = box.firstElementChild, scale = $('hvScale');
    if (card) {
      var left = $('heroArt').offsetLeft + x + 38, top = y - 35, room = $('hero').clientWidth - 14 - card.offsetWidth;
      card.classList.toggle('beside', left <= room && top >= 12 && !card.classList.contains('g-empty'));
      box.style.left = Math.min(left, room).toFixed(0) + 'px';
      box.style.top = Math.max(12, top).toFixed(0) + 'px';
    }
    var km = kmPx * 2 > 150 ? 1 : kmPx * 2 > 60 ? 2 : 5;
    scale.hidden = false;
    scale.firstElementChild.style.width = (km * kmPx).toFixed(0) + 'px';
    scale.lastElementChild.textContent = km + ' km';
  }
  // the newest picture of each area, from data/overlays.json
  function zonePics() {
    return overlays.map(function (o) {
      var n = parseOverlayName(o.label), b = o.bounds;
      return n && n.side === 'After' ? { url: 'data/' + o.file, y: n.y, s: Math.min(b[0][0], b[1][0]), n: Math.max(b[0][0], b[1][0]), w: Math.min(b[0][1], b[1][1]), e: Math.max(b[0][1], b[1][1]) } : null;
    }).filter(Boolean);
  }
  function inPic(q, p) { var la = Number(p.lat), lo = Number(p.lon); return la >= q.s && la <= q.n && lo >= q.w && lo <= q.e; }
  function renderHero() {
    var f = newestAlert(), pics = zonePics(), q = null;
    renderNewest(f);
    if (!hero) return;
    if (!pics.length) { if (overlaysAsked) { hero.show(null); $('hero').classList.add('shown'); } return; }
    if (f) q = pics.filter(function (x) { return inPic(x, f.properties); })[0];
    q = q || pics[0];
    var kx = 111.32 * Math.cos((q.s + q.n) / 2 * Math.PI / 180), wide = (q.e - q.w) * kx, high = (q.n - q.s) * 110.574, focus = null;
    var html = features.filter(function (x) { return worthVisit(x.properties) && inPic(q, x.properties); }).map(function (x) {
      var p = x.properties, px = (p.lon - q.w) / (q.e - q.w), py = (q.n - p.lat) / (q.n - q.s), now = x === f;
      if (now) focus = { x: px, y: py };
      return '<a href="#map/' + idOf(p) + '" tabindex="-1" title="' + esc(typeName(shownType(p))) + '"' + (now ? ' class="now"' : '') + ' style="left:' + (px * 100).toFixed(2) + '%;top:' + (py * 100).toFixed(2) +
        '%;--y:' + py.toFixed(3) + ';--r:' + (Math.sqrt(Number(p.area_m2) || 0) * 0.15 / wide).toFixed(2) + '%"></a>';
    }).join('');
    $('hvCredit').textContent = t('hero.credit', { y: q.y });
    hero.show({ url: q.url, ratio: wide / high, km: wide, focus: focus, rings: html });
  }
  // One of the pictures on the home page and in "How it works": they are real alerts of ours too
  // wanted: the alert to show. If it ever leaves the list, the strongest one like it.
  function example(wanted, ok) {
    var best = null;
    features.forEach(function (f) {
      var p = f.properties;
      if (!ok(p, idOf(p)) || !zonePair(p)) return;
      if (!best || idOf(p) === wanted || (idOf(best.properties) !== wanted && conf(p) > conf(best.properties))) best = f;
    });
    return best;
  }
  function renderShow() {
    var f = newestAlert(), p = f && f.properties;
    var line = p ? [typeName(shownType(p)), lowFirst(t('globe.size', { n: num(p.area_m2) })), zoneName(p.zone)].join(comma()) : t('al.notifBody');
    $('doNotif').textContent = $('howNotif').textContent = line;
    function fits(id, parts) { var el = $(id), w = el.clientWidth / parts; return w ? el.clientHeight / w : 0; }   // 0: this page is not open
    ['doMap', 'howPair'].forEach(function (id) {
      var ratio = fits(id, 2), ex = ratio ? example(CONFIG.EXAMPLE, function (q, k) { return verdictOf(k) === 'real' && worthVisit(q); }) : null;
      if (ex) { var sp = snapParts(ex.properties, ex, ratio); $(id).innerHTML = snapPic(sp, 'Before') + snapPic(sp, 'After'); }
    });
    var tall = fits('howTypes', 3);
    if (tall) $('howTypes').innerHTML = [0, 1, 2].map(function (k) {
      var ex = example(CONFIG.KINDS[k], function (q, id) { return labelOf(id) === k && worthVisit(q); });
      return ex ? snapPic(snapParts(ex.properties, ex, tall), 'After', '', labelName(k)) : '';
    }).join('');
  }
  var howGlobe = null;
  function startHowGlobe() {
    if (howGlobe) { howGlobe.refresh(); return; }
    if (!window.DSGlobe) return;
    try { howGlobe = window.DSGlobe.create({ box: $('howGlobeBox'), canvas: $('howGlobe'), lon: 53.75, lat: 23.4, size: 0.42, turn: 2400, pass: 3200, orbit: 14000 }); } catch (e) {}
  }
  function alertPhoto(lat, lon) {
    // Esri photo around the alert: zoom 18 tiles shown at half size (sharp on phones), alert in the middle
    var z = 18, n = Math.pow(2, z), size = 128, half = 40 / size, s = Math.sin(lat * Math.PI / 180);
    var fx = (lon + 180) / 360 * n, fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, html = '';
    for (var ty = Math.floor(fy - half); ty <= Math.floor(fy + half); ty++) {
      for (var tx = Math.floor(fx - half); tx <= Math.floor(fx + half); tx++) {
        html += '<img alt="" src="' + ESRI_URL.replace('{z}', z).replace('{y}', ty).replace('{x}', tx) + '" style="left:calc(50% + ' +
          ((tx - fx) * size).toFixed(1) + 'px);top:calc(50% + ' + ((ty - fy) * size).toFixed(1) + 'px)">';
      }
    }
    return html;
  }
  function newestAlert() {
    // newest alert that is not a false alarm, not probably permitted and not what the AI calls moving sand
    var best = null, bestDate = '';
    features.forEach(function (f) {
      var p = f.properties;
      if (verdictOf(idOf(p)) === 'false' || permitted(p) || aiSand(p) || !isFinite(Number(p.lat)) || !isFinite(Number(p.lon))) return;
      var d = alertDate(p);
      if (!best || d > bestDate ||
        (d === bestDate && (Number(p.confidence) || 0) > (Number(best.properties.confidence) || 0))) { best = f; bestDate = d; }
    });
    return best;
  }
  function renderNewest(f) {
    var html;
    if (f) {
      var p = f.properties, id = idOf(p), d = alertDate(p), sp = snapParts(p, f, 1);
      html = '<a class="g-alert" href="#map/' + id + '">' +
        (sp ? '<span class="g-pics" aria-hidden="true">' + ['Before', 'After'].map(function (k) { return '<span class="snap" style="' + esc(sp[k].style) + '">' + sp.svg + '<span class="snap-label">' + esc(sp[k].two[1]) + '</span></span>'; }).join('') + '</span>'
          : '<span class="g-thumb" aria-hidden="true">' + alertPhoto(Number(p.lat), Number(p.lon)) + '</span>') +
        '<span class="g-txt">' +
        '<small>' + esc(t('globe.newest')) + (d ? comma() + esc(dayName(d, 'short')) : '') + '</small>' +
        '<b>' + esc(typeName(shownType(p))) + '</b>' +
        '<span>' + esc(t('globe.size', { n: num(p.area_m2) })) + '</span>' +
        '<span class="g-go">' + esc(t('globe.open')) + '</span>' +
        '</span></a>';
    } else {
      html = '<div class="g-alert g-empty">' +
        '<span class="g-thumb" aria-hidden="true">' + SAT_ICON + '</span>' +
        '<span class="g-txt">' +
        '<small>' + esc(t('globe.newest')) + '</small>' +
        '<b>' + esc(t(!dataLoaded ? 'globe.loading' : loadFailed ? 'globe.loadFail' : 'globe.none')) + '</b>' +
        (!dataLoaded ? '' : '<span>' + esc(loadFailed ? t('globe.loadFailSub') : lastCheck ? t('globe.noneChecked', { d: dayName(lastCheck) }) : t('globe.noneSub')) + '</span>') +
        '</span></div>';
    }
    if (html !== cardHtml) { $('gAlertBox').innerHTML = html; cardHtml = html; if (hero) hero.refresh(); }
  }

  // ---------------- alert map ----------------
  var map = null, alertLayer, zoneLayer = null, pinLayer = null, badgeLayer = null, ringLayer = null, flyTimer = 0, leftTile = null, rightTile = null, layerById = {}, pinById = {};
  var openAlertId = null;       // the alert whose details are open, so they stay open when the alerts are drawn again
  var pendingFocus = '';        // alert id from a #map/<id> link, focused once the data is in
  function renderZones() {
    if (!map || !zoneLayer) return;
    zoneLayer.clearLayers();
    watchZones.forEach(function (z) {
      var b = z.bbox;   // [west, south, east, north]
      L.rectangle([[b[1], b[0]], [b[3], b[2]]], { color: '#0c2831', weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(zoneLayer);
    });
    // towns and farm belt: shown in grey, not watched
    skipAreas.forEach(function (a) {
      L.polygon(a.pts.map(function (p) { return [p[1], p[0]]; }), {
        color: '#6b6b6b', weight: 1, dashArray: '3 4', fillColor: '#3a3a3a', fillOpacity: 0.2, interactive: false
      }).addTo(zoneLayer);
    });
    $('skipNote').hidden = !skipAreas.length;
  }
  function sameSpot(p, id) {
    var c = String(id).split(',');
    return Math.abs(Number(p.lat) - Number(c[0])) < 2e-5 && Math.abs(Number(p.lon) - Number(c[1])) < 2e-5;
  }
  function tryFocus() {
    if (!pendingFocus || !map) return;
    var target = pendingFocus, hit = null, inLatest = false;
    features.forEach(function (f) { if (!hit && sameSpot(f.properties, target)) { hit = f; inLatest = true; } });
    if (!hit) pastAlerts.forEach(function (f) { if (!hit && sameSpot(f.properties, target)) hit = f; });
    if (!hit) {
      if (dataLoaded && histLoaded && !lookAgain(target)) {
        pendingFocus = askedFor = '';
        $('toolsNote').textContent = t('map.notFound');
        if (location.hash !== '#map') { try { history.replaceState(null, '', '#map'); } catch (e) {} }
        try { $('toolsNote').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
      return;
    }
    pendingFocus = askedFor = '';
    $('toolsNote').textContent = '';
    if (hit === openFeature) return;
    view = inLatest ? 'latest' : 'history';
    // clear the filters, so the alert is on the map
    if (filtered().indexOf(hit) < 0) {
      stopRoute();
      clearFilters();
      zoneSel = statusSel = '';
      $('visitOnly').checked = false;
    }
    fillFilters();
    renderAlerts(false);
    showAlert(hit, 'link');
  }
  var leftSel = $('leftLayer'), rightSel = $('rightLayer'), toggle = $('compareToggle'), slider = $('compareSlider');
  var ESRI_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  // Esri has sharp imagery of Al Dhafra up to zoom 18 but none at zoom 19 (its tiles say "Map data not yet available"),
  // so both maps stop at zoom 18.
  var MAX_ZOOM = 18;
  // Sentinel-2 yearly images have 10 m pixels (sharpest at zoom 14), and past zoom 15 they turn into blur,
  // so the map stays at zoom 15 or less while one of them is being compared.
  var CMP_MAX_ZOOM = 15;
  var ESRI_ATTR = 'Imagery &copy; Esri and its partners';
  var EOX_YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024];
  var compareOptions = [];
  var overlays = [], overlaysAsked = false;   // the before and after pictures of our areas

  // Zone images are named like "Madinat Zayed outskirts before (2025-09)" in data/overlays.json.
  // Split the name into zone, before/after and date, so menus can be translated and the labels on the map kept short.
  function parseOverlayName(name) {
    var m = /^(.*\S)\s+(before|after)\s*\((\d{4})(-\d{2})?\)\s*$/i.exec(String(name || ''));
    // the date is wrapped in direction marks, so "2025-09" doesn't turn into "09-2025" inside Arabic text
    return m ? { zone: m[1], side: m[2].toLowerCase() === 'before' ? 'Before' : 'After', y: m[3], d: '\u2066' + m[3] + (m[4] || '') + '\u2069' } : null;
  }

  function buildCompareOptions() {
    compareOptions = [];
    EOX_YEARS.forEach(function (y) {
      compareOptions.push({
        key: 'eox-' + y, label: function () { return t('cmp.eox', { y: y }); },
        short: function () { return t('cmp.eoxShort', { y: y }); },
        make: function (pane) {
          return L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-' + y + '_3857/default/g/{z}/{y}/{x}.jpg', {
            pane: pane, maxNativeZoom: 14, maxZoom: MAX_ZOOM,
            attribution: 'Sentinel-2 cloudless ' + y + ' - <a href="https://s2maps.eu" target="_blank" rel="noopener">s2maps.eu</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data ' + y + ')'
          });
        }
      });
    });
    compareOptions.push({
      key: 'esri', label: function () { return t('cmp.esri'); },
      short: function () { return t('cmp.esriShort'); },
      make: function (pane) { return L.tileLayer(ESRI_URL, { pane: pane, maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: ESRI_ATTR }); }
    });
    overlays.forEach(function (o, i) {
      var n = parseOverlayName(o.label);
      compareOptions.push({
        key: 'ov-' + i,
        label: function () { return n ? t('cmp.zone' + n.side, { zone: zoneName(n.zone), d: n.d }) : o.label; },
        short: function () { return n ? t('cmp.short' + n.side, { y: n.y }) : o.label; },
        make: function (pane) {
          return L.imageOverlay('data/' + o.file, o.bounds, { pane: pane, attribution: 'Contains modified Copernicus Sentinel data' + (n ? ' ' + n.y : '') });
        }
      });
    });
  }
  function optionByKey(k) {
    for (var i = 0; i < compareOptions.length; i++) if (compareOptions[i].key === k) return compareOptions[i];
    return null;
  }
  function fillCompareSelects(l, r) {
    var html = compareOptions.map(function (o) { return '<option value="' + esc(o.key) + '">' + esc(o.label()) + '</option>'; }).join('');
    leftSel.innerHTML = html;
    rightSel.innerHTML = html;
    leftSel.value = optionByKey(l) ? l : 'eox-2019';
    rightSel.value = optionByKey(r) ? r : 'esri';
  }
  function setCompareLayers() {
    if (leftTile) { map.removeLayer(leftTile); leftTile = null; }
    if (rightTile) { map.removeLayer(rightTile); rightTile = null; }
    var on = toggle.checked;
    // while comparing, alert shapes show only their outline, so the ground under them stays visible
    Object.keys(layerById).forEach(function (id) {
      var g = layerById[id];
      if (g && g.eachLayer) g.eachLayer(function (l) {
        var base = l.options && typeof l.options.baseFill === 'number' ? l.options.baseFill : (l.getRadius ? 0.45 : 0.3);
        if (l.setStyle) l.setStyle({ fillOpacity: on ? 0 : base });
      });
    });
    if (on) {
      var lo = optionByKey(leftSel.value), ro = optionByKey(rightSel.value);
      if (lo) leftTile = lo.make('leftPane').addTo(map);
      if (ro) rightTile = ro.make('rightPane').addTo(map);
      // the labels on the map are short ("Before · 2025"); the menus keep the full names
      $('labelLeft').textContent = lo ? (lo.short || lo.label)() : '';
      $('labelRight').textContent = ro ? (ro.short || ro.label)() : '';
    }
    // Sentinel-2 images (yearly maps and the zone images) have 10 m pixels: zoom out so they stay sharp
    var yearly = on && [leftSel.value, rightSel.value].some(function (k) { return k.indexOf('eox-') === 0 || k.indexOf('ov-') === 0; });
    map.setMaxZoom(yearly ? CMP_MAX_ZOOM : MAX_ZOOM);
    $('cmpHelp').textContent = on ? cmpHelpText() : '';
    $('compareBar').classList.toggle('on', on);
    map.getContainer().classList.toggle('comparing', on);   // the pins and a route step aside, so the ground stays visible
    $('tool').classList.toggle('cmp', on);
    askPhotoDate();
    ['sliderWrap', 'divider', 'labelLeft', 'labelRight'].forEach(function (id) { $(id).style.display = on ? 'block' : 'none'; });
    updateClip();
    runFlicker();
    var own = $('detail').querySelector('[data-act=compare]');
    if (own) own.textContent = t(on ? 'cmp.stop' : 'sv.map');
  }
  // Two ways to compare: drag a slider, or flick between the two images so anything that changed blinks.
  var cmpMode = 'slide', flickTimer = null, flickAfter = true;
  function cmpHelpText() {
    var yearly = [leftSel.value, rightSel.value].some(function (k) { return k.indexOf('eox-') === 0 || k.indexOf('ov-') === 0; });
    return t(cmpMode === 'flicker' ? 'cmp.helpFlicker' : 'cmp.help') + (yearly ? ' ' + t('cmp.help10m') : '');
  }
  function setCmpMode(m) {
    cmpMode = m === 'flicker' ? 'flicker' : 'slide';
    ['modeSlide', 'modeFlicker'].forEach(function (bid) {
      var on = (bid === 'modeFlicker') === (cmpMode === 'flicker');
      $(bid).setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (toggle.checked) $('cmpHelp').textContent = cmpHelpText();
    runFlicker();
    updateClip();
  }
  function runFlicker() {
    if (flickTimer) { clearInterval(flickTimer); flickTimer = null; }
    flickAfter = true;
    if (map && toggle.checked && cmpMode === 'flicker') flickTimer = setInterval(function () { flickAfter = !flickAfter; showFlick(); }, 800);
    showFlick();
  }
  function showFlick() {
    if (!map) return;
    var on = toggle.checked && cmpMode === 'flicker', lab = $('labelFlick');
    map.getPane('rightPane').style.visibility = on && !flickAfter ? 'hidden' : '';
    lab.style.display = on ? 'block' : 'none';
    if (on) lab.textContent = (flickAfter ? $('labelRight') : $('labelLeft')).textContent;
  }
  $('modeSlide').addEventListener('click', function () { setCmpMode('slide'); });
  $('modeFlicker').addEventListener('click', function () { setCmpMode('flicker'); });
  function updateClip() {
    if (!map) return;
    var pane = map.getPane('rightPane');
    if (!toggle.checked) { pane.style.clip = ''; return; }
    var slide = cmpMode !== 'flicker';
    ['sliderWrap', 'divider', 'labelLeft', 'labelRight'].forEach(function (id) { $(id).style.display = slide ? 'block' : 'none'; });
    if (!slide) { pane.style.clip = ''; return; }
    var size = map.getSize();
    var x = size.x * Number(slider.value) / 100;
    var nw = map.containerPointToLayerPoint([0, 0]);
    var se = map.containerPointToLayerPoint([size.x, size.y]);
    var clipX = map.containerPointToLayerPoint([x, 0]).x;
    pane.style.clip = 'rect(' + nw.y + 'px, ' + se.x + 'px, ' + se.y + 'px, ' + clipX + 'px)';
    $('divider').style.left = x + 'px';
    $('labelLeft').style.left = '';
    $('labelLeft').style.right = (size.x - x + 8) + 'px';
    $('labelRight').style.right = '';
    $('labelRight').style.left = (x + 8) + 'px';
    // keep each name on its own side of the line, shortened with "..." if it doesn't fit
    var lw = x - 16, rw = size.x - x - 16;
    $('labelLeft').style.maxWidth = Math.max(0, lw) + 'px';
    $('labelRight').style.maxWidth = Math.max(0, rw) + 'px';
    $('labelLeft').style.visibility = lw < 48 ? 'hidden' : '';
    $('labelRight').style.visibility = rw < 48 ? 'hidden' : '';
  }

  // the map's own buttons, in the page's language
  var baseMaps = null, layerBox = null;
  function nameControls() {
    [map, repMap].forEach(function (m) {
      if (m) [['in', 'map.in'], ['out', 'map.out']].forEach(function (x) {
        var a = m.getContainer().querySelector('.leaflet-control-zoom-' + x[0]);
        a.title = t(x[1]);
        a.setAttribute('aria-label', t(x[1]));
      });
    });
    if (!map) return;
    if (layerBox) layerBox.remove();
    var names = {};
    names[esc(t('map.sat'))] = baseMaps.Satellite;
    names[esc(t('map.street'))] = baseMaps.Streets;
    layerBox = L.control.layers(names, null, { position: 'topright' }).addTo(map);
    var b = layerBox.getContainer().querySelector('.leaflet-control-layers-toggle');
    b.title = t('map.layers');
    b.setAttribute('aria-label', t('map.layers'));
  }
  function noMapLib(id) {
    var el = $(id);
    if (el) el.innerHTML = '<div class="map-fail"><p>' + esc(t('map.noLib')) + '</p><button class="btn sm" type="button" data-reload>' + esc(t('map.reload')) + '</button></div>';
  }
  function initMap() {
    if (map) return;
    if (!window.L) { noMapLib('map'); return; }
    map = L.map('map', { maxZoom: MAX_ZOOM }).setView([23.4, 53.75], 9);
    // under the photos from the internet: our own pictures of the two areas, so the map shows the ground without a signal too
    map.createPane('basePane').style.zIndex = 150;
    map.createPane('leftPane').style.zIndex = 230;
    map.createPane('rightPane').style.zIndex = 240;
    var base = {
      'Satellite': L.tileLayer(ESRI_URL, { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: ESRI_ATTR }),
      // Esri's street map: unlike OpenStreetMap's own servers, it also loads when the page is opened from a folder
      'Streets': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: 'Map &copy; Esri and its partners' })
    };
    base.Satellite.addTo(map);
    baseMaps = base;
    nameControls();
    L.control.scale({ imperial: false }).addTo(map);
    var dateBox = L.control({ position: 'bottomright' });
    dateBox.onAdd = function () { photoEl = L.DomUtil.create('div', 'photo-date'); photoEl.hidden = true; return photoEl; };
    dateBox.addTo(map);
    map.on('baselayerchange', function (e) { photoOn = e.layer === base.Satellite; askPhotoDate(); });
    map.on('moveend zoomend', askPhotoDate);
    map.on('zoomend', zoomLook);
    map.createPane('routePane').style.zIndex = 390;   // under the alerts
    map.createPane('ringPane').style.zIndex = 420;
    map.createPane('pinsPane').style.zIndex = 605;
    map.createPane('stopPane').style.zIndex = 610;
    routeLayer = L.layerGroup().addTo(map);
    // phones and tablets: the picture credits get a line of their own, so they never cover the compare slider
    var credit = map.attributionControl && map.attributionControl.getContainer();
    function placeCredit() {
      if (!credit) return;
      var corner = map.getContainer().querySelector('.leaflet-bottom.leaflet-right');
      if (narrow()) $('mapCredit').appendChild(credit); else if (corner) corner.appendChild(credit);
      showToMap();
    }
    placeCredit();
    if (narrowMq && narrowMq.addEventListener) narrowMq.addEventListener('change', placeCredit);
    else if (narrowMq && narrowMq.addListener) narrowMq.addListener(placeCredit);
    zoneLayer = L.featureGroup().addTo(map);
    drawPermits();
    renderZones();
    ringLayer = L.layerGroup().addTo(map);
    alertLayer = L.featureGroup().addTo(map);
    pinLayer = L.layerGroup().addTo(map);
    badgeLayer = L.layerGroup().addTo(map);
    map.on('move zoom resize viewreset', updateClip);
    if (myPos) showMe();
    slider.addEventListener('input', updateClip);
    toggle.addEventListener('change', setCompareLayers);
    leftSel.addEventListener('change', setCompareLayers);
    rightSel.addEventListener('change', setCompareLayers);
    buildCompareOptions();
    fillCompareSelects('eox-2019', 'esri');
    fillFilters();
    renderAlerts(true);

    if (overlays.length) useOverlays();
    zoomLook();
  }
  // data/overlays.json: the before and after pictures of our areas. The opening picture, the list, each alert and the compare slider use them.
  function setOverlays(list) {
    overlaysAsked = true;
    overlays = (Array.isArray(list) ? list : []).filter(function (o) { return o && o.file && o.bounds; });
    renderStats();
    if (map && overlays.length) { useOverlays(); renderAlerts(false); }
  }
  function useOverlays() {
    buildCompareOptions();
    var b = overlays.findIndex(function (o) { return /before/i.test(o.label || ''); });
    var a = overlays.findIndex(function (o) { return /after/i.test(o.label || ''); });
    fillCompareSelects(b >= 0 ? 'ov-' + b : 'eox-2019', a >= 0 ? 'ov-' + a : 'esri');
    setCompareLayers();
    if (baseLayer) baseLayer.remove();
    baseLayer = basePics();
    zoomLook();
  }
  var baseLayer = null;
  function basePics() {
    return L.layerGroup(overlays.filter(function (o) { return /after/i.test(o.label || ''); }).map(function (o) {
      return L.imageOverlay('data/' + o.file, o.bounds, { pane: 'basePane', interactive: false });
    }));
  }
  // Far out, each area is one badge with its number of alerts. Closer in, each alert has a pin. From zoom 15 on, its outline
  // is large enough, and the pins step aside so the ground shows.
  var FAR = 11, NEAR = 15;
  function zoomLook() {
    if (!map) return;
    var z = map.getZoom(), el = map.getContainer();
    el.classList.toggle('far', z < FAR);
    el.classList.toggle('near', z >= NEAR);
    if (baseLayer) { if (z <= 16) baseLayer.addTo(map); else baseLayer.remove(); }   // larger than this, the picture is too heavy for phones
  }

  // ---- what the list and the map show ----
  var zoneSel = '', statusSel = '';   // the area and the kind of alert picked with the buttons above the list
  function fillFilters() {
    var types = {}, years = {}, zones = {};
    currentSet().forEach(function (f) {
      types[shownType(f.properties)] = true;
      zones[f.properties.zone] = true;
      if (f.properties.year) years[f.properties.year] = true;
    });
    if (zoneSel && !zones[zoneSel]) zoneSel = '';
    var ySel = $('fYear'), yv = ySel.value;
    ySel.innerHTML = '<option value="">' + esc(t('f.allYears')) + '</option>' + Object.keys(years).sort().map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
    }).join('');
    ySel.value = years[yv] ? yv : '';
    $('yearWrap').hidden = view !== 'history';
    document.querySelectorAll('#viewSeg button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-view') === view ? 'true' : 'false'); });
    var tSel = $('fType'), ty = tSel.value;
    tSel.innerHTML = '<option value="">' + esc(t('f.allTypes')) + '</option>' + Object.keys(types).sort().map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(typeName(v)) + '</option>';
    }).join('');
    tSel.value = types[ty] ? ty : '';
  }
  function clearFilters() { $('fType').value = $('fYear').value = ''; $('fConf').value = '0'; $('fConfVal').textContent = '0'; }

  // skip: a filter to leave out ('zone', 'status' or 'year'), to count what choosing it would show
  function filtered(skip) {
    var type = $('fType').value, minC = Number($('fConf').value);
    var year = (view === 'history' && skip !== 'year') ? $('fYear').value : '';
    return currentSet().filter(function (f) {
      var p = f.properties;
      if (year && String(p.year) !== year) return false;
      if (zoneSel && skip !== 'zone' && p.zone !== zoneSel) return false;
      if (statusSel && skip !== 'status' && kindOf(p) !== statusSel) return false;
      if (type && shownType(p) !== type) return false;
      if (conf(p) < minC) return false;
      if (visitOnly() && !worthVisit(p)) return false;
      return true;
    }).sort(function (a, b) {
      var pa = a.properties, pb = b.properties, by = sortBy(), d = 0;
      if (by === 'near' && myPos) d = distKm(pa) - distKm(pb);
      else if (by === 'new') { var da = alertDate(pa), db = alertDate(pb); d = da < db ? 1 : da > db ? -1 : 0; }
      else if (by === 'big') d = (Number(pb.area_m2) || 0) - (Number(pa.area_m2) || 0);
      else if (by === 'conf') d = rank(pa) - rank(pb);
      return d || ((pb.confidence || 0) - (pa.confidence || 0));
    });
  }
  // "most important first": places worth a visit, then permitted works, then false alarms and sand. The strongest change leads each group.
  function rank(p) { return worthVisit(p) ? 0 : permitted(p) ? 1 : 2; }
  function shortZone(z) { return (T[lang] && T[lang]['near.' + z]) || zoneName(z); }   // "Madinat Zayed" for "Madinat Zayed outskirts"
  // The areas, and the kinds of alert. The second row is also the key to the pins: on wide screens it lies on the map.
  function renderChips() {
    var zones = {}, kinds = {}, all = filtered('zone'), byKind = filtered('status');
    currentSet().forEach(function (f) { zones[f.properties.zone || ''] = 0; });
    all.forEach(function (f) { zones[f.properties.zone || '']++; });
    byKind.forEach(function (f) { var k = kindOf(f.properties); kinds[k] = (kinds[k] || 0) + 1; });
    function chip(row, v, on, label, n, pin) {
      return '<button class="chip" type="button" data-' + row + '="' + esc(v) + '" aria-pressed="' + on + '">' + (pin ? '<i class="pin ' + pin + '"></i>' : '') + '<span dir="auto">' + esc(label) + '</span><b>' + num(n) + '</b></button>';
    }
    var names = Object.keys(zones).filter(Boolean).sort(function (a, b) { return zones[b] - zones[a]; });
    keepFocus($('areaChips'), 'data-zone', names.length > 1 ? chip('zone', '', !zoneSel, t('f.allZones'), all.length) +
      names.map(function (z) { return chip('zone', z, zoneSel === z, shortZone(z), zones[z]); }).join('') : '');
    keepFocus($('statusChips'), 'data-kind', ['real', 'new', 'permit', 'sand', 'false'].filter(function (k) { return kinds[k] || statusSel === k; }).map(function (k) {
      return chip('kind', k, statusSel === k, t(KIND_TEXT[k]), kinds[k] || 0, k);
    }).join(''));
    $('areaChips').hidden = names.length < 2;
  }
  // draw a row of buttons again without taking the keyboard's place away
  function keepFocus(box, attr, html) {
    var at = box.contains(document.activeElement) ? document.activeElement.getAttribute(attr) : null, left = box.scrollLeft;
    if (box.innerHTML !== html) box.innerHTML = html;
    box.scrollLeft = left;
    if (at !== null) { var b = Array.prototype.filter.call(box.children, function (x) { return x.getAttribute(attr) === at; })[0]; if (b) b.focus({ preventScroll: true }); }
  }
  $('areaChips').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-zone]') : null;
    if (b) { zoneSel = b.getAttribute('data-zone'); renderAlerts(true); }
  });
  $('statusChips').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-kind]') : null;
    if (b) { var k = b.getAttribute('data-kind'); statusSel = statusSel === k ? '' : k; renderAlerts(true); }
  });
  $('filterBtn').addEventListener('click', function () {
    var box = $('filters');
    box.hidden = !box.hidden;
    this.setAttribute('aria-expanded', box.hidden ? 'false' : 'true');
  });
  $('filterClear').addEventListener('click', function () { clearFilters(); renderAlerts(true); });
  // ---- sorting the list, and "Nearest to me" ----
  var myPos = null, meLayer = null;   // [lat, lon] once the visitor shares their location
  function sortBy() { return $('fSort').value; }
  function distKm(p) {
    if (!myPos) return 0;
    var rad = Math.PI / 180, la = Number(p.lat) * rad, lb = myPos[0] * rad;
    var dLat = la - lb, dLon = (Number(p.lon) - myPos[1]) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function distText(km) {
    if (km < 1) return num(Math.max(10, Math.round(km * 100) * 10)) + ' ' + t('unit.m');
    return (km < 10 ? (Math.round(km * 10) / 10).toFixed(1) : num(km)) + ' ' + t('unit.km');
  }
  function showMe() {
    if (!map || !myPos) return;
    if (meLayer) meLayer.setLatLng(myPos);
    else meLayer = L.circleMarker(myPos, { radius: 7, color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1, interactive: false }).addTo(map);
  }
  $('fSort').addEventListener('change', function () {
    var sel = this, note = $('sortNote');
    note.textContent = '';
    if (sel.value !== 'near' || myPos) { renderAlerts(false); return; }
    function fail() { note.textContent = t('sort.locFail'); if (sel.value === 'near') { sel.value = 'conf'; renderAlerts(false); } }
    if (!navigator.geolocation) { fail(); return; }
    note.textContent = t('sort.locating');
    navigator.geolocation.getCurrentPosition(function (pos) {
      myPos = [pos.coords.latitude, pos.coords.longitude];
      note.textContent = '';
      showMe();
      if (sel.value === 'near') renderAlerts(false);
    }, fail, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  });
  // ---------------- before and after pictures of an alert ----------------
  // The zone images in data/overlays.json are the Sentinel-2 images of each watch zone before and after.
  // An alert shows the same small piece of both images around it, with a ring around the place,
  // so the change can be seen at once. Alerts from past years were found in other images, so they don't get them.
  function zonePair(p) {
    if (!p || p.year) return null;
    var lat = Number(p.lat), lon = Number(p.lon), pick = { Before: null, After: null };
    overlays.forEach(function (o, i) {
      var n = parseOverlayName(o.label), b = o.bounds;
      if (!n || pick[n.side]) return;
      var s = Math.min(b[0][0], b[1][0]), nn = Math.max(b[0][0], b[1][0]);
      var w = Math.min(b[0][1], b[1][1]), e = Math.max(b[0][1], b[1][1]);
      if (lat >= s && lat <= nn && lon >= w && lon <= e) pick[n.side] = { o: o, n: n, i: i, s: s, nn: nn, w: w, e: e };
    });
    return pick.Before && pick.After ? pick : null;
  }
  // ---- The latest picture: the newest clear Sentinel-2 image of an alert's place ----
  // From Microsoft's free Planetary Computer: no key, and nothing about the visitor is sent, only the place.
  // If it can't be reached, or no clear image was taken lately, the box keeps its two pictures.
  var PC_URL = 'https://planetarycomputer.microsoft.com/api/';
  var LATEST_DAYS = 40, LATEST_WAIT = 15000;
  var scenes = {};   // alert id -> { state: 'wait', 'ok' or 'none', at, id, day, url, box }
  function pcJson(path) {
    return fetch(PC_URL + path, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
  }
  function findScene(p) {
    var lat = Number(p.lat), lon = Number(p.lon), now = Date.now(), errors = 0;
    var box = [lon - 0.001, lat - 0.001, lon + 0.001, lat + 0.001].map(function (n) { return n.toFixed(4); }).join(',');
    return pcJson('stac/v1/search?collections=sentinel-2-l2a&bbox=' + box + '&datetime=' + isoDay(now - LATEST_DAYS * 864e5) + '/' + isoDay(now + 864e5) +
      '&limit=20&fields=id,properties.datetime,properties.eo:cloud_cover,-assets,-links,-geometry').then(function (r) {   // only what is needed: 2 KB instead of 170
      var list = (r && Array.isArray(r.features) ? r.features : []).filter(function (s) {
        return s && /^[\w.-]+$/.test(s.id) && s.properties && s.properties.datetime && !(s.properties['eo:cloud_cover'] >= 80);
      }).sort(function (a, b) { return a.properties.datetime < b.properties.datetime ? 1 : -1; });
      // newest first: the first one where the satellite saw clear ground at this very place (4: plants, 5: bare ground)
      return (function next(i) {
        if (i >= Math.min(list.length, 6)) return null;
        return pcJson('data/v1/item/point/' + lon.toFixed(5) + ',' + lat.toFixed(5) + '?collection=sentinel-2-l2a&item=' + encodeURIComponent(list[i].id) + '&assets=SCL').then(function (v) {
          var c = v && v.values && v.values[0];
          return c === 4 || c === 5 ? { id: list[i].id, day: String(list[i].properties.datetime).slice(0, 10) } : next(i + 1);
        }, function (e) { if (++errors > 1) throw e; return next(i + 1); });
      })(0);
    });
  }
  // the picture itself, square, with the same colours as our before and after pictures
  function sceneUrl(id, b) {
    return PC_URL + 'data/v1/item/bbox/' + [b.w, b.s, b.e, b.nn].map(function (n) { return n.toFixed(5); }).join(',') +
      '/480x480.png?collection=sentinel-2-l2a&item=' + encodeURIComponent(id) + '&assets=B04&assets=B03&assets=B02&rescale=1000,4500&nodata=0&resampling=bilinear';
  }
  // Looked for when an alert's box opens, once per alert. When it is ready, the open box shows it.
  function askScene(p, f, box) {
    var id = idOf(p), had = scenes[id], late = false;
    if (had && (had.state !== 'none' || Date.now() - had.at < 60000)) return;
    if (navigator.onLine === false) return;
    scenes[id] = { state: 'wait', at: Date.now() };
    function give(s) {
      scenes[id] = s || { state: 'none', at: Date.now() };
      if (!late) refreshSnaps(p, f);
    }
    // a slow connection: stop waiting. If the picture still comes, the box has it the next time it opens.
    setTimeout(function () { if (scenes[id].state === 'wait') { give(null); late = true; } }, LATEST_WAIT);
    findScene(p).then(function (s) {
      if (!s) { give(null); return; }
      var img = new Image(), url = sceneUrl(s.id, box);
      img.onload = function () { give({ state: 'ok', at: Date.now(), id: s.id, day: s.day, url: url, box: box }); };
      img.onerror = function () { give(null); };
      img.src = url;
    }).catch(function () { give(null); });
  }
  function refreshSnaps(p, f) {
    var id = idOf(p), old = openFeature === f ? $('detail').querySelector('.snaps') : null;
    if (old) {
      var had = document.activeElement === old, box = document.createElement('div');
      box.innerHTML = snapsHtml(p, f);
      var now = box.firstChild;
      old.replaceWith(now);
      if (had) now.focus();
      if (sv && sv.opener === old) sv.opener = now;
    }
    // the large pictures are open: add this one, without changing what is on show
    if (sv && sv.id === id && sv.mode) { var m = sv.mode; openSnapView(id, sv.opener); setSvMode(m); }
  }

  // The cropped before and after pictures of an alert and the ring around it, or null without zone images.
  // ratio: how high a picture is, compared with its width (3 to 4, or 1 for three small square ones)
  function snapParts(p, f, ratio) {
    ratio = ratio || 0.75;
    var pair = zonePair(p);
    if (!pair) return null;
    var B = pair.Before, A = pair.After;
    var s = Math.max(B.s, A.s), n = Math.min(B.nn, A.nn), w = Math.max(B.w, A.w), e = Math.min(B.e, A.e);
    var rings = [], g = f && f.geometry;
    if (g && g.type === 'Polygon') rings = g.coordinates;
    else if (g && g.type === 'MultiPolygon') g.coordinates.forEach(function (poly) { rings = rings.concat(poly); });
    var lat = Number(p.lat), lon = Number(p.lon);
    var minX = lon, maxX = lon, minY = lat, maxY = lat;
    rings.forEach(function (r) {
      r.forEach(function (c) { minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]); minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]); });
    });
    // a piece of ground around the alert: at least 600 m wide, and 2.6 times the alert's size
    var cy = (minY + maxY) / 2, cx = (minX + maxX) / 2;
    var mLat = 111320, mLon = 111320 * Math.cos(cy * Math.PI / 180);
    var wide = Math.max(600, 2.6 * Math.max((maxX - minX) * mLon, (maxY - minY) * mLat * 4 / 3));
    var dLon = Math.min(wide / mLon, e - w), dLat = Math.min(wide * ratio / mLat, n - s);
    var x0 = Math.min(Math.max(cx - dLon / 2, w), e - dLon);     // kept inside the images
    var y1 = Math.max(Math.min(cy + dLat / 2, n), s + dLat);
    function crop(o) {
      var fx = dLon / (o.e - o.w), fy = dLat / (o.nn - o.s);
      var px = fx < 1 ? (x0 - o.w) / (o.e - o.w) / (1 - fx) * 100 : 0;
      var py = fy < 1 ? (o.nn - y1) / (o.nn - o.s) / (1 - fy) * 100 : 0;
      return "background-image:url('" + (o.url || 'data/' + encodeURI(o.o.file)) + "');background-size:" + (100 / fx).toFixed(2) + '% ' + (100 / fy).toFixed(2) +
        '%;background-position:' + px.toFixed(3) + '% ' + py.toFixed(3) + '%';
    }
    function sx(x) { return ((x - x0) / dLon * 100).toFixed(2); }
    function sy(y) { return ((y1 - y) / dLat * 100).toFixed(2); }
    // a ring around the alert shows where to look without covering the pixels that changed
    // (sizes in hundredths of the picture's width and height)
    var rx = Math.max(13, (maxX - minX) / dLon * 50 + 5);
    var ry = Math.max(13, (maxY - minY) / dLat * 50 * ratio + 5) / ratio;
    var shapes = '<ellipse cx="' + sx(cx) + '" cy="' + sy(cy) + '" rx="' + rx.toFixed(2) + '" ry="' + ry.toFixed(2) + '"/>';
    var svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + shapes + '</svg>';
    var sc = scenes[idOf(p)], out = {
      svg: svg, box: { w: x0, e: x0 + dLon, s: y1 - dLat, nn: y1 },
      Before: { style: crop(pair.Before), label: t('cmp.shortBefore', { y: pair.Before.n.y }), two: [t('sv.before'), pair.Before.n.y] },
      After: { style: crop(pair.After), label: t('cmp.shortAfter', { y: pair.After.n.y }), two: [t('sv.after'), pair.After.n.y] }
    };
    if (sc && sc.state === 'ok') out.Latest = {
      style: crop({ url: sc.url, w: sc.box.w, e: sc.box.e, s: sc.box.s, nn: sc.box.nn }),
      label: t('cmp.shortLatest', { d: dayName(sc.day) }), two: [t('sv.latest'), dayName(sc.day, 'short')], day: sc.day
    };
    return out;
  }
  function snapPic(sp, side, cls, label) {
    return '<span class="snap' + (cls || '') + '" data-side="' + side + '" style="' + esc(sp[side].style) + '">' + sp.svg +
      '<span class="snap-label">' + esc(label || sp[side].label) + '</span></span>';
  }
  // three small pictures in a row: the words go under each one, so they don't cover the ground
  function snapCol(sp, side) {
    var x = sp[side];
    return '<span class="snap-col" data-side="' + side + '">' +
      (x ? '<span class="snap" style="' + esc(x.style) + '">' + sp.svg + '</span>' : '<span class="snap wait"><i>' + esc(t('pop.latestWait')) + '</i></span>') +
      '<b>' + esc(x ? x.two[0] : t('sv.latest')) + '</b> <small>' + esc(x ? x.two[1] : '…') + '</small></span>';
  }
  function snapsHtml(p, f) {
    var sp = snapParts(p, f, 1);
    if (!sp) return '';
    askScene(p, f, sp.box);
    var sc = scenes[idOf(p)], three = !!sc && sc.state !== 'none';   // the latest picture is here or on its way
    if (!three) sp = snapParts(p, f);
    // tapping the pictures opens them larger
    var said = three ? ['Before', 'After', 'Latest'].map(function (k) { return sp[k] ? sp[k].two.join(' ') : t('pop.latestWait') + ' ' + t('sv.latest'); }).join(' ') : sp.Before.label + ' ' + sp.After.label;
    return '<button class="snaps' + (three ? ' three' : '') + '" type="button" data-act="snapview" data-id="' + idOf(p) + '" aria-label="' + esc(said + '. ' + t('pop.snapsAria')) + '">' +
      (three ? snapCol(sp, 'Before') + ' ' + snapCol(sp, 'After') + ' ' + snapCol(sp, 'Latest') : snapPic(sp, 'Before') + ' ' + snapPic(sp, 'After')) + '</button>' +
      '<p class="snap-note">' + esc(t('pop.snapNote')) + '</p>';
  }
  // What the AI, trained on the team's checks, decided an alert is, and whether the team agreed. People can correct it.
  function aiAgrees(p, v, lab) {
    var k = typeKey(p);
    if (v === 'false') return k === 'natural sand';
    if (k === 'natural sand') return false;
    return lab === 0 || lab === 1 || lab === 2 ? CLASS_KEYS[lab] === k : true;   // real damage without one type: any damage type counts
  }
  function aiRow(p, v, lab) {
    var k = typeKey(p);
    if (k === 'unclassified') return v ? '' : '<dt>' + esc(t('d.ai')) + '</dt><dd class="ai">' + esc(t('pop.aiNone')) + '</dd>';
    return '<dt>' + esc(t('d.ai')) + '</dt><dd class="ai">' + esc(k === 'natural sand' ? t('pop.aiSand') : typeName(k)) +
      '<span>' + esc(t(!v ? 'pop.aiHow' : aiAgrees(p, v, lab) ? 'pop.aiAgree' : 'pop.aiDiffer')) + '</span></dd>';
  }
  function sawBtn(k, id) {
    return '<button class="btn quiet sm" type="button" data-act="saw" data-v="' + k + '" data-id="' + id + '">' +
      esc(k === 'none' ? t('pop.seenNone') : k === 'cleared' ? t('pop.seenCleared') : typeName(k)) + '</button>';
  }
  // ---- Next steps for an alert ----
  // The date of the next automatic check, in UAE time (UTC+4 all year). Nothing is promised if the checks have stopped.
  function nextCheck() {
    var now = Date.now() + 4 * 36e5, today = isoDay(now);
    if (!lastCheck || now - Date.parse(lastCheck) > 15 * 864e5) return '';
    var add = (CONFIG.CHECK_DAY - new Date(now).getUTCDay() + 7) % 7;
    if (!add && lastCheck >= today) add = 7;   // today's check is done
    return isoDay(now + add * 864e5);
  }
  function nextHtml(p, id) {
    var drive = 'https://www.google.com/maps/dir/?api=1&destination=' + Number(p.lat).toFixed(5) + ',' + Number(p.lon).toFixed(5);
    var check = p.year ? '' : nextCheck();
    return '<div class="pop-next"><div class="pop-next-top"><b>' + esc(t('next.title')) + '</b>' + (check ? ' <span>' + esc(t('next.check', { d: dayName(check, 'week') })) + '</span>' : '') + '</div>' +
      '<div class="pop-actions">' +
      '<a class="btn quiet sm" href="' + drive + '" target="_blank" rel="noopener">' + esc(t('pop.dir')) + '</a>' +
      '<button class="btn quiet sm" type="button" data-act="share" data-id="' + id + '">' + esc(t('pop.share')) + '</button>' +
      // the government's line is for places that still look like damage: not for false alarms, moving sand or permitted works
      (!p.year && worthVisit(p) ? '<button class="btn quiet sm" type="button" data-act="call" data-id="' + id + '">' + esc(t('next.call', { n: CONFIG.GOV_LINE })) + '</button>' : '') +
      '<button class="btn quiet sm" type="button" data-act="report" data-id="' + id + '">' + esc(t('pop.report')) + '</button>' +
      '</div></div>';
  }
  function callWords(p) {
    var k = shownType(p), near = (T[lang] && T[lang]['near.' + p.zone]) || zoneName(p.zone) || t('globe.pin');
    return t('next.words', {
      what: t('next.w.' + (['dump', 'digging', 'tracks'].indexOf(k) >= 0 ? k : 'other')), zone: near,
      lat: Number(p.lat).toFixed(5), lon: Number(p.lon).toFixed(5)
    });
  }
  // "Call 800555": who answers, when to call, and the words to read out with the place in them
  function openCallCard(id, opener) {
    var f = findById(id);
    if (!f) return;
    closeSnapView(true);
    var el = document.createElement('div');
    el.className = 'snapview';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'svTitle');
    el.dir = lang === 'ar' ? 'rtl' : 'ltr';
    el.innerHTML = '<div class="sv-box call-card">' +
      '<div class="sv-head"><h3 id="svTitle" aria-level="2">' + esc(t('next.call', { n: CONFIG.GOV_LINE })) + '</h3>' +
      '<button type="button" class="sv-x" data-sv="close" aria-label="' + esc(t('sv.close')) + '">×</button></div>' +
      '<p>' + esc(t('next.callWho')) + '</p>' +
      '<p class="call-say">' + esc(t('next.say')) + '</p>' +
      '<blockquote id="callWords">' + esc(callWords(f.properties)).replace(/\d+\.\d{5}/g, '<bdi dir="ltr">$&</bdi>') + '</blockquote>' +
      '<div class="sv-actions"><button type="button" class="btn quiet sm" data-sv="copy">' + esc(t('next.copy')) + '</button>' +
      '<a class="btn sm" href="tel:' + CONFIG.GOV_LINE + '">' + esc(t('next.now')) + '</a></div>' +
      '</div>';
    document.body.appendChild(el);
    sv = { el: el, timer: null, opener: opener || null, id: id };
    el.querySelector('.sv-x').focus();
  }
  function copyCallWords(btn) {
    var q = $('callWords');
    function pick() {   // no clipboard: select the words, so they can be copied by hand
      var r = document.createRange(), s = window.getSelection();
      r.selectNodeContents(q); s.removeAllRanges(); s.addRange(r);
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { pick(); return; }
    navigator.clipboard.writeText(q.textContent).then(function () {
      btn.textContent = t('pop.copied');
      setTimeout(function () { btn.textContent = t('next.copy'); }, 2000);
    }, pick);
  }

  // ---- The date of the sharp photo on the map ----
  // Esri's map is put together from photos taken on different days. Its server says which day for any place.
  var PHOTO_URL = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/';
  var photoEl = null, photoOn = true, photoTimer = null, photoDays = {};
  function askPhotoDate() {
    clearTimeout(photoTimer);
    photoTimer = setTimeout(showPhotoDate, 400);   // once the map has stopped moving
  }
  function showPhotoDate() {
    if (!map || !photoEl) return;
    // from zoom 14 on, one photo fills the view. While comparing, other pictures cover it.
    var z = map.getZoom(), c = map.getCenter(), key = z + '/' + c.lat.toFixed(3) + ',' + c.lng.toFixed(3);
    var day = photoOn && !toggle.checked && z >= 14 && z <= 18 ? photoDays[key] : '';
    photoEl.hidden = !day;
    photoEl.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (day) photoEl.textContent = t('map.photoDate', { d: dayName(day) });
    if (day !== undefined) return;
    photoDays[key] = '';
    fetch(PHOTO_URL + (28 - z) + '/query?geometry=' + c.lng.toFixed(5) + ',' + c.lat.toFixed(5) +
      '&geometryType=esriGeometryPoint&inSR=4326&outFields=SRC_DATE2&returnGeometry=false&f=json', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var ms = d && d.features && d.features[0] && d.features[0].attributes ? Number(d.features[0].attributes.SRC_DATE2) : 0;
        if (!(ms > Date.UTC(2000, 0, 1) && ms < Date.now() + 864e5)) return;
        photoDays[key] = isoDay(ms);
        showPhotoDate();
      })
      .catch(function () { delete photoDays[key]; });   // no signal: ask again the next time the map stops here
  }

  // ---------------- "Plan my route": one round through the places worth a visit ----------------
  // Alerts close together are one stop. Each area gets its own trip, cut into parts of at most nine stops, because
  // that is what one Google Maps link takes. The lines on the map show the order; Google Maps finds the roads.
  var STOP_M = 500, TRIP_MAX = 9;
  var OUT_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16 17 7M9 7h8v8"/></svg>';
  var routeOn = false, routeLayer = null, trips = [], stopOf = {}, visitWas = false, sortWas = 'conf';
  function metres(a, b) { return Math.sqrt(Math.pow((a[1] - b[1]) * KX, 2) + Math.pow((a[0] - b[0]) * KY, 2)); }
  function makeStops(list) {
    var groups = [];
    list.forEach(function (f) {
      var p = f.properties, x = { at: [Number(p.lat), Number(p.lon)], id: idOf(p), zone: p.zone || '', c: Number(p.confidence) || 0 };
      // an alert that touches several groups joins them into one
      var near = groups.filter(function (g) { return g[0].zone === x.zone && g.some(function (y) { return metres(x.at, y.at) <= STOP_M; }); });
      groups = groups.filter(function (g) { return near.indexOf(g) < 0; });
      groups.push([].concat.apply([x], near));
    });
    return groups.map(function (g) {
      var top = g.reduce(function (a, b) { return b.c > a.c ? b : a; });   // the strongest alert stands for the stop
      return { at: top.at, id: top.id, zone: top.zone, ids: g.map(function (y) { return y.id; }) };
    });
  }
  // A short round from `from` through all the stops and back: always on to the nearest next stop, then turn pieces of
  // the round about while that makes it shorter.
  function orderStops(stops, from) {
    function length(o) {
      return o.reduce(function (s, x, i) { return s + metres(i ? o[i - 1].at : from, x.at); }, metres(o[o.length - 1].at, from));
    }
    var best = stops, bestLen = Infinity, n = stops.length;
    var starts = n <= 20 ? stops : stops.slice().sort(function (a, b) { return metres(from, a.at) - metres(from, b.at); }).slice(0, 1);
    starts.forEach(function (first) {
      var left = stops.filter(function (x) { return x !== first; }), o = [first];
      while (left.length) {
        var here = o[o.length - 1].at;
        left.sort(function (a, b) { return metres(here, a.at) - metres(here, b.at); });
        o.push(left.shift());
      }
      var now = length(o);
      for (var again = true; again;) {
        again = false;
        for (var i = 0; i < n - 1; i++) {
          for (var j = i + 1; j < n; j++) {
            var turned = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1)), l = length(turned);
            if (l < now - 1) { o = turned; now = l; again = true; }
          }
        }
      }
      if (now < bestLen) { best = o; bestLen = now; }
    });
    // the same round either way: start at the nearer end
    return metres(from, best[0].at) > metres(from, best[n - 1].at) ? best.slice().reverse() : best;
  }
  function tripUrl(stops) {
    var at = stops.map(function (s) { return s.at[0].toFixed(5) + ',' + s.at[1].toFixed(5); }), q = ['api=1', 'travelmode=driving'];
    // a phone starts from where it is; on a computer the route starts at the first stop, so it shows at once
    if (deviceKind() === 'desktop' && at.length > 1) q.push('origin=' + encodeURIComponent(at.shift()));
    q.push('destination=' + encodeURIComponent(at.pop()));
    if (at.length) q.push('waypoints=' + encodeURIComponent(at.join('|')));
    return 'https://www.google.com/maps/dir/?' + q.join('&');
  }
  function planRoute(list) {
    var from = myPos || CONFIG.PATROL_FROM, zones = {}, no = 0;
    trips = []; stopOf = {};
    makeStops(list).forEach(function (s) { (zones[s.zone] = zones[s.zone] || []).push(s); });
    Object.keys(zones).map(function (z) { return orderStops(zones[z], from); })
      .sort(function (a, b) { return metres(from, a[0].at) - metres(from, b[0].at); })   // the nearest area first
      .forEach(function (o) {
        var parts = Math.ceil(o.length / TRIP_MAX);
        for (var i = 0; i < parts; i++) {
          var stops = o.slice(Math.round(o.length * i / parts), Math.round(o.length * (i + 1) / parts));
          stops.forEach(function (s) { s.no = ++no; s.ids.forEach(function (id) { stopOf[id] = s.no; }); });
          trips.push({
            zone: stops[0].zone, part: parts > 1 ? i + 1 : 0, stops: stops,
            km: stops.reduce(function (m, s, k) { return m + (k ? metres(stops[k - 1].at, s.at) : 0); }, 0) / 1000
          });
        }
      });
  }
  // the alerts that pass the filters, in the order the list shows them
  function shownList() {
    var out = filtered();
    if (!routeOn) { trips = []; stopOf = {}; return out; }
    planRoute(out);
    if (sortBy() === 'route') out.sort(function (a, b) { return stopOf[idOf(a.properties)] - stopOf[idOf(b.properties)]; });
    return out;
  }
  function tripName(tr) {
    var z = shortZone(tr.zone) || t('globe.pin');
    return tr.part ? t('route.part', { z: z, n: tr.part }) : z;
  }
  function drawRoute() {
    var bar = $('routeBar');
    routeLayer.clearLayers();
    map.getContainer().classList.toggle('has-route', routeOn);
    if ($('tool').classList.contains('routing') !== routeOn) { $('tool').classList.toggle('routing', routeOn); map.invalidateSize({ animate: false }); }   // small phones: more room for the map
    bar.hidden = !routeOn;
    if (!routeOn) { bar.innerHTML = ''; return; }
    trips.forEach(function (tr) {
      var line = tr.stops.map(function (s) { return s.at; });
      if (line.length > 1) {
        L.polyline(line, { pane: 'routePane', interactive: false, color: '#fff', weight: 7, opacity: 0.8 }).addTo(routeLayer);
        L.polyline(line, { pane: 'routePane', interactive: false, color: '#0c2831', weight: 3.5, dashArray: '2 8' }).addTo(routeLayer);
      }
      tr.stops.forEach(function (s) {
        L.marker(s.at, {
          pane: 'stopPane', riseOnHover: true, title: t('route.stop', { n: s.no }),
          icon: L.divIcon({ className: 'stop-pin', html: '<b>' + s.no + '</b>', iconSize: [30, 38], iconAnchor: [15, 38] })
        }).on('click keypress', function (e) {
          if (e.type === 'keypress') {   // Enter or Space, like any button
            if (['Enter', ' '].indexOf(e.originalEvent.key) < 0) return;
            e.originalEvent.preventDefault();
          }
          openById(s.id);
        }).addTo(routeLayer);
      });
    });
    bar.dir = lang === 'ar' ? 'rtl' : 'ltr';
    bar.innerHTML = '<div class="rb-head"><b>' + esc(t('route.title')) + '</b><button type="button" class="rb-x" data-rb="off" aria-label="' + esc(t('route.hide')) + '">×</button></div>' +
      (trips.length ? '<p class="rb-safe">' + esc(t('route.safe')) + '</p>' + trips.map(function (tr, k) {
        var n = tr.stops.length, name = tripName(tr);
        return '<div class="rb-trip"><button type="button" class="rb-go" data-rb="zoom" data-v="' + k + '" title="' + esc(t('route.zoom', { z: name })) + '"><b>' + esc(name) + '</b><small>' +
          esc(t(n === 1 ? 'route.one' : n === 2 ? 'route.two' : 'route.many', { n: n, d: distText(tr.km) })) + '</small></button>' +
          '<a class="btn sm" href="' + esc(tripUrl(tr.stops)) + '" target="_blank" rel="noopener" title="' + esc(t('route.open')) + '">' + esc(t('pop.gmaps')) + OUT_ICON + '</a></div>';
      }).join('') : '<p class="rb-safe">' + esc(t('route.none')) + '</p>');
  }
  // show one trip, or every trip of the first area, beside or above the bar with the links
  function fitRoute(k) {
    var show = trips.filter(function (tr, i) { return k === undefined ? tr.zone === trips[0].zone : i === k; }), pts = [];
    show.forEach(function (tr) { tr.stops.forEach(function (s) { pts.push(s.at); }); });
    if (!pts.length) return;
    if (map._animatingZoom) { map.once('zoomend', function () { fitRoute(k); }); return; }
    // beside the card or above it, whichever leaves the route more room
    var size = map.getSize(), w = $('routeBar').offsetWidth, h = $('routeBar').offsetHeight, top = $('compareBar').offsetHeight ? 74 : 46;
    var beside = Math.min((size.x - w - 64) / 1.4, size.y - top - 40) > Math.min((size.x - 48) / 1.4, size.y - top - h - 22);
    map.fitBounds(L.latLngBounds(pts), { maxZoom: 15, paddingTopLeft: [24, top], paddingBottomRight: beside ? [w + 40, 40] : [24, h + 22] });
  }
  // the sort menu has "Route order" while a route is on
  function syncRouteSort() {
    var sel = $('fSort'), opt = sel.querySelector('option[value=route]');
    if (routeOn && !opt) {
      sortWas = sel.value;
      opt = document.createElement('option');
      opt.value = 'route';
      sel.insertBefore(opt, sel.firstChild);
      sel.value = 'route';
    } else if (!routeOn && opt) {
      var now = sel.value;
      opt.remove();
      sel.value = now === 'route' ? sortWas : now;
      opt = null;
    }
    if (opt) opt.textContent = t('sort.route');
  }
  function stopRoute() {
    if (!routeOn) return;
    routeOn = false;
    $('visitOnly').checked = visitWas;
    syncRouteSort();
  }
  $('planRoute').addEventListener('click', function () {
    if (!map) return;
    if (routeOn) { stopRoute(); renderAlerts(true); return; }
    routeOn = true;
    visitWas = $('visitOnly').checked;
    $('visitOnly').checked = true;
    syncRouteSort();
    if (!$('mapGuide').hidden) showGuide(false);
    if (toggle.checked) { toggle.checked = false; setCompareLayers(); }
    renderAlerts(true);
    toMapTop();
  });
  $('routeBar').addEventListener('click', function (e) {
    var x = e.target.closest ? e.target.closest('[data-rb]') : null;
    if (!x) return;
    if (x.getAttribute('data-rb') === 'zoom') { closeDetail(); fitRoute(Number(x.getAttribute('data-v'))); return; }
    stopRoute();
    renderAlerts(true);
    (openFeature ? $('detail').querySelector('.back') : $('planRoute')).focus({ preventScroll: true });
  });

  // ---------------- one alert: its details take the list's place, beside the map ----------------
  function detailHtml(p, f) {
    var id = idOf(p), v = verdictOf(id), lab = labelOf(id), allowed = permitted(p), inArea = v === 'false' ? null : permitArea(p), d = p.year ? '' : alertDate(p);
    var earth = 'https://earth.google.com/web/@' + p.lat + ',' + p.lon + ',300a,1500d,35y,0h,0t,0r';
    var gmaps = 'https://www.google.com/maps/@' + p.lat + ',' + p.lon + ',500m/data=!3m1!1e3';
    var at = steps.indexOf(f), chev = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="';
    var checked = v ? esc(t(v === 'false' ? 'pop.false' : allowed ? 'pop.realPermit' : 'pop.real')) + (v === 'real' && lab !== undefined && lab !== 3 ? comma() + esc(lowFirst(labelName(lab))) : '') : esc(t('pop.notChecked'));
    return '<div class="d-top"><button class="back" type="button" data-d="back">' + chev + 'M15 5l-7 7 7 7"/></svg>' + esc(t('back.all')) + '</button>' +
      (at >= 0 && steps.length > 1 ? '<span class="d-step"><button type="button" data-d="prev" aria-label="' + esc(t('d.prev')) + '"' + (at ? '' : ' disabled') + '>' + chev + 'M15 5l-7 7 7 7"/></svg></button>' +
        '<small>' + esc(t('d.of', { i: at + 1, n: steps.length })) + '</small>' +
        '<button type="button" data-d="next" aria-label="' + esc(t('d.next')) + '"' + (at < steps.length - 1 ? '' : ' disabled') + '>' + chev + 'M9 5l7 7-7 7"/></svg></button></span>' : '') + '</div>' +
      '<h1 id="detailTitle" tabindex="-1">' + (stopOf[id] ? '<span class="stop-no" title="' + esc(t('route.stop', { n: stopOf[id] })) + '">' + stopOf[id] + '</span>' : '') + esc(typeName(shownType(p))) + '</h1>' +
      '<p class="d-where">' + esc(zoneName(p.zone) || t('globe.pin')) + (p.year ? comma() + esc(p.year) : d ? '<br>' + esc(t('d.seen', { d: dayName(d) })) : '') + '</p>' +
      stamp(p) +
      snapsHtml(p, f) +
      '<button class="btn wide" type="button" data-act="compare" data-id="' + id + '">' + esc(t(toggle.checked ? 'cmp.stop' : 'sv.map')) + '</button>' +
      (inspector ? teamHtml(p, id, v, lab, allowed) : '') +
      '<dl class="d-facts">' +
      '<dt>' + esc(t('pop.area')) + '</dt><dd>' + esc(t('globe.size', { n: num(p.area_m2) })) + '<span>' + esc(pitchText(p.area_m2)) + '</span></dd>' +
      '<dt>' + esc(t('pop.conf')) + '</dt><dd>' + conf(p) + '%<i class="meter"><i style="width:' + conf(p) + '%"></i></i><span>' + esc(t('legend.hint')) + '</span></dd>' +
      '<dt>' + esc(t('d.check')) + '</dt><dd class="check">' + checked + '</dd>' +
      aiRow(p, v, lab) +
      '</dl>' +
      (inArea ? '<p class="pop-permit">' + esc(t('pop.permitMap', { n: inArea.name || '-' })) + '</p>' : '') +
      nextHtml(p, id) +
      // real damage can be cleared up later, and an alert nobody has checked may be nothing: anyone who has been there can tell the team
      (inspector || v === 'false' || (v && allowed) ? '' : '<div class="pop-team"><b class="pop-what">' + esc(t(v ? 'pop.gone' : 'pop.seen')) + '</b><div class="pop-actions">' +
        (v ? ['cleared'] : ['dump', 'digging', 'tracks', 'none', 'cleared']).map(function (k) { return sawBtn(k, id); }).join('') + '</div></div>') +
      '<details class="d-more"><summary>' + esc(t('d.more')) + '</summary>' +
      '<p>' + esc(t('pop.before')) + ': ' + periodHtml(p.before_period) + '</p><p>' + esc(t('pop.after')) + ': ' + periodHtml(p.after_period) + '</p>' +
      '<p><a href="' + earth + '" target="_blank" rel="noopener">' + esc(t('pop.earth')) + '</a> &nbsp; <a href="' + gmaps + '" target="_blank" rel="noopener">' + esc(t('pop.gmaps')) + '</a></p></details>';
  }
  // the inspector view's buttons: is it real, what is it, is it permitted
  function teamHtml(p, id, v, lab, allowed) {
    return '<div class="pop-team team"><b class="pop-what">' + esc(t('pop.team')) + '</b>' +
      '<div class="pop-actions">' +
      '<button class="btn real sm" type="button" data-act="real" data-id="' + id + '">' + esc(t('pop.real')) + '</button>' +
      '<button class="btn false sm" type="button" data-act="false" data-id="' + id + '">' + esc(t('pop.false')) + '</button>' +
      '<button class="btn quiet sm" type="button" data-act="clear" data-id="' + id + '">' + esc(t('pop.clear')) + '</button>' +
      '</div>' +
      (v === 'real' ? '<div class="pop-what">' + esc(t('pop.what')) + '</div><div class="pop-actions">' +
        [0, 1, 2].map(function (k) {
          return '<button class="btn quiet sm' + (lab === k ? ' on' : '') + '" type="button" data-act="label" data-v="' + k + '" aria-pressed="' + (lab === k) + '" data-id="' + id + '">' + esc(labelName(k)) + '</button>';
        }).join('') + '</div><div class="pop-what">' + esc(t('pop.permitAsk')) + '</div><div class="pop-actions">' +
        '<button class="btn quiet sm' + (markedPermit(id) ? ' on' : '') + '" type="button" data-act="permit" aria-pressed="' + markedPermit(id) + '" data-id="' + id + '">' + esc(t('pop.permit')) + '</button></div>' : '') +
      '<p class="pop-mark">' + (v ? esc(t('pop.marked')) + ': ' + esc(t(v === 'false' ? 'pop.false' : allowed ? 'pop.realPermit' : 'pop.real')) +
        (lab !== undefined ? '. ' + esc(t('pop.label')) + ': ' + esc(labelName(lab)) : '') : esc(t('pop.notChecked'))) + '</p>' +
      '</div>';
  }
  var steps = [];         // the alerts "previous" and "next" go through: the list as it was when the first one was opened
  var listTop = 0;        // where the list was, to go back to it
  function renderDetail() {
    var box = $('detail'), f = openFeature, was = document.activeElement, key = f && box.contains(was) ? ['data-act', 'data-d', 'data-v'].map(function (a) { return was.getAttribute(a); }).join() : '';
    var more = box.querySelector('.d-more'), open = !!more && more.open && box.getAttribute('data-id') === (f ? idOf(f.properties) : '');
    box.hidden = !f;
    $('panelList').hidden = !!f;
    $('tool').classList.toggle('one', !!f);
    box.innerHTML = f ? detailHtml(f.properties, f) : '';
    box.setAttribute('data-id', f ? idOf(f.properties) : '');
    if (open) box.querySelector('.d-more').open = true;
    // drawn again after a check was marked: the keyboard stays where it was
    if (key) Array.prototype.some.call(box.querySelectorAll('button'), function (b) {
      if (['data-act', 'data-d', 'data-v'].map(function (a) { return b.getAttribute(a); }).join() !== key) return false;
      b.focus({ preventScroll: true });
      return true;
    });
  }
  // from: 'list', 'pin', 'step' (previous and next) or 'link' (the address says which)
  function showAlert(f, from) {
    var first = !openFeature, id = idOf(f.properties);
    if (first) {
      steps = shownList();
      listTop = narrow() ? window.scrollY : $('panel').scrollTop;
    }
    openFeature = f;
    openAlertId = id;
    if (!$('mapGuide').hidden) showGuide(false);   // they've found how it works
    // the address bar shows the alert's own link, so it can be copied or reloaded, and Back returns to the list
    if (current === 'map' && window.history && history.pushState) {
      try {
        if (first && from !== 'link') history.pushState({ ds: 1 }, '', '#map/' + id); else history.replaceState(history.state, '', '#map/' + id);
      } catch (e) {}
    }
    renderDetail();
    markOpen();
    var low = splitView();
    goTo(ringOf(f).box, { below: low });
    if (from !== 'pin') $('detailTitle').focus({ preventScroll: true });
  }
  function openById(id, from) { var f = findById(id); if (f) showAlert(f, from || 'pin'); }
  function closeDetail(byAddress) {
    if (!openFeature) return;
    var id = openAlertId, had = $('detail').contains(document.activeElement);
    openFeature = openAlertId = null;
    renderDetail();
    markOpen();
    if (!byAddress && window.history && history.replaceState && current === 'map') {
      try { if (history.state && history.state.ds) history.back(); else history.replaceState(null, '', '#map'); } catch (e) {}
    }
    if (narrow()) window.scrollTo(0, listTop); else $('panel').scrollTop = listTop;
    var item = had ? $('list').querySelector('[data-id="' + id + '"]') : null;
    if (item) item.focus({ preventScroll: true });
  }
  // the ring around an alert's place: its middle, how wide it is in metres, and the piece of the map it needs
  function ringOf(f) {
    var b = L.geoJSON(f).getBounds(), r = Math.max(45, b.getNorthEast().distanceTo(b.getSouthWest()) * 0.57);
    return { at: b.getCenter(), r: r, box: b.getCenter().toBounds(r * 2) };
  }
  // the open alert on the map: a pink ring around the place, and its pin larger
  // Pins that lie close together also cover each other's edges. Open the one closest to the finger, and of pins on almost
  // the same spot the one drawn on top.
  function pinAt(e) {
    if (!e.originalEvent) return null;
    var at = map.mouseEventToContainerPoint(e.originalEvent), near = Infinity, best = null, all = Object.keys(pinById).map(function (id) {
      var m = pinById[id], d = at.distanceTo(map.latLngToContainerPoint(m.getLatLng()));
      near = Math.min(near, d);
      return { m: m, d: d };
    });
    all.forEach(function (x) { if (x.d <= near + 3 && (!best || x.m.options.zIndexOffset > best.options.zIndexOffset)) best = x.m; });
    return best;
  }
  function markOpen() {
    if (!map) return;
    ringLayer.clearLayers();
    Object.keys(pinById).forEach(function (id) { var el = pinById[id].getElement(); if (el) el.classList.toggle('sel', id === openAlertId); });
    if (!openFeature) return;
    var ring = ringOf(openFeature);
    [['#0c2831', 7, 0.45], ['#ff2fa8', 3.5, 1]].forEach(function (x) {
      L.circle(ring.at, { pane: 'ringPane', radius: ring.r, color: x[0], weight: x[1], opacity: x[2], fill: false, interactive: false }).addTo(ringLayer);
    });
  }
  $('detail').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-d]') : null, i;
    if (!b) return;
    if (b.getAttribute('data-d') === 'back') { closeDetail(); return; }
    i = steps.indexOf(openFeature) + (b.getAttribute('data-d') === 'next' ? 1 : -1);
    if (steps[i]) showAlert(steps[i], 'step');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !sv && openFeature && $('detail').contains(document.activeElement)) closeDetail();
  });

  // ---- phones and tablets: the panel lies over the lower part of the map, and slides up over it as the page scrolls ----
  var narrowMq = window.matchMedia ? window.matchMedia('(max-width: 860px) and (min-height: 481px), (max-width: 620px)') : null;
  function narrow() { return !!(narrowMq && narrowMq.matches); }
  function glide(top) { window.scrollTo({ top: Math.max(0, top), behavior: calm() ? 'auto' : 'smooth' }); }
  // an alert is open: the upper part of the screen shows the place, the rest its details. Gives the part of the map that is covered.
  function splitView() {
    if (!narrow()) { $('panel').scrollTop = 0; return 0; }
    var high = $('mapBox').offsetHeight, seen = Math.min(high - 18, Math.max(190, Math.round(window.innerHeight * 0.36)));
    glide(high - 18 - seen);
    return high - seen;
  }
  function toMapTop() { if (narrow()) glide(0); }
  function showToMap() { $('toMap').hidden = !(current === 'map' && narrow() && window.scrollY > $('mapBox').offsetHeight * 0.72); }
  $('toMap').addEventListener('click', toMapTop);
  window.addEventListener('scroll', showToMap, { passive: true });

  function listItem(f, near) {
    var p = f.properties, id = idOf(p), sp = snapParts(p, f, 1), btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'alert-item ' + kindOf(p);
    btn.setAttribute('data-id', id);
    btn.innerHTML = (sp ? '<span class="snap" style="' + esc(sp.After.style) + '">' + sp.svg + '</span>' : '<span class="yr">' + (p.year ? esc(p.year) : '<i class="pin ' + kindOf(p) + '"></i>') + '</span>') +
      '<span class="txt"><b>' + (stopOf[id] ? '<span class="stop-no" title="' + esc(t('route.stop', { n: stopOf[id] })) + '">' + stopOf[id] + '</span>' : '') + esc(typeName(shownType(p))) + '</b>' +
      '<span class="meta">' + esc(zoneName(p.zone) || t('globe.pin')) + '</span>' +
      '<span class="meta">' + num(p.area_m2) + ' ' + esc(t('unit.m2')) + comma() + esc(lowFirst(t('pop.conf'))) + ' ' + conf(p) + '%' + (near ? ' <span class="away">' + esc(t('list.away', { d: distText(distKm(p)) })) + '</span>' : '') + '</span>' +
      stamp(p) + '</span>';
    btn.addEventListener('click', function () { showAlert(f, 'list'); });
    return btn;
  }
  function renderAlerts(fit) {
    if (!map) return;
    alertLayer.clearLayers();
    pinLayer.clearLayers();
    layerById = {};
    pinById = {};
    var list = $('list'), shown = shownList(), set = currentSet(), latest = lastSeen();
    var ready = view === 'history' ? histLoaded : dataLoaded, ids = {};
    renderHistBars();
    if (!ready) list.innerHTML = '<div class="empty">' + esc(t('list.loading')) + '</div>';
    else if (view === 'latest' && loadFailed && !set.length) list.innerHTML = '<div class="empty">' + esc(t('list.loadFail')) +
      '<br><button class="btn quiet sm" type="button" data-retry>' + esc(t('list.retry')) + '</button></div>';
    else if (!set.length) list.innerHTML = '<div class="empty">' + esc(t(view === 'history' ? 'list.histEmpty' : 'list.empty')) + '</div>';
    else if (!shown.length) list.innerHTML = '<div class="empty">' + esc(t('list.noMatch')) + '</div>';
    else list.innerHTML = '';
    var near = sortBy() === 'near' && myPos, rows = document.createDocumentFragment();

    shown.forEach(function (f) {
      var p = f.properties, id = idOf(p), kind = kindOf(p), c = KIND_COLOR[kind], sand = kind === 'sand';
      var fill = kind === 'false' ? 0.12 : 0.2, dotFill = 0.4;
      var layer = L.geoJSON(f, {
        style: { color: c, weight: 3, dashArray: sand ? '6 4' : null, fillOpacity: toggle.checked ? 0 : fill, baseFill: fill },
        pointToLayer: function (feat, ll) {
          return L.circleMarker(ll, { radius: 9, color: c, weight: 3, dashArray: sand ? '4 3' : null, fillOpacity: toggle.checked ? 0 : dotFill, baseFill: dotFill });
        }
      });
      function open() { showAlert(f, 'pin'); }
      layer.on('click', open);
      layer.addTo(alertLayer);
      layerById[id] = layer;
      if (isFinite(Number(p.lat)) && isFinite(Number(p.lon)) && !ids[id]) {
        ids[id] = true;
        pinById[id] = L.marker([Number(p.lat), Number(p.lon)], {
          pane: 'pinsPane', keyboard: false, title: typeName(shownType(p)), zIndexOffset: ({ 'new': 400, real: 300, permit: 200 }[kind] || 0) + Math.min(99, Math.round((p.area_m2 || 0) / 1000)),   // the bigger one on top
          icon: L.divIcon({ className: 'map-pin' + (kind === 'new' && alertDate(p) === latest ? ' fresh' : ''), html: '<i class="pin ' + kind + '"></i>', iconSize: [32, 32] })
        }).on('click', function (e) { (pinAt(e) || this).open(); }).addTo(pinLayer);
        pinById[id].open = open;
      }
      rows.appendChild(listItem(f, near));
    });
    list.appendChild(rows);
    $('dlList').hidden = !shown.length;
    renderBadges(shown);
    renderChips();
    renderVisit();
    renderListHead(shown, set);

    // on the way to one alert (a link, a notification, the home page's card) this first view is set in one step
    var how = fitRoom(shown.length ? alertLayer.getBounds() : null);
    if (pendingFocus) how.animate = false;
    drawRoute();
    if (fit && trips.length) fitRoute();
    else if (fit && shown.length) { how.maxZoom = 14; map.fitBounds(alertLayer.getBounds(), how); }
    else if (fit && watchZones.length && zoneLayer) map.fitBounds(zoneLayer.getBounds(), how);
    if (openFeature) renderDetail();
    markOpen();
  }
  // Room around the alerts: clear of the map's buttons and of the key to the pins. If that would push one area a whole
  // zoom step away, it may fill the map to its edges instead.
  function fitRoom(bounds) {
    var low = narrow() ? 46 : 84;
    if (bounds && zoneSel && map.getBoundsZoom(bounds, false, L.point(24, 24)) > map.getBoundsZoom(bounds, false, L.point(56, 64 + low))) return { padding: [12, 12] };
    return { paddingTopLeft: [28, 64], paddingBottomRight: [28, low] };
  }
  // the line above the list, and how many filters are on
  function renderListHead(shown, set) {
    var checked = 0, real = 0, on = ($('fType').value ? 1 : 0) + (Number($('fConf').value) ? 1 : 0) + (view === 'history' && $('fYear').value ? 1 : 0);
    set.forEach(function (f) { var v = verdictOf(idOf(f.properties)); if (v) { checked++; if (v === 'real') real++; } });
    $('listSum').innerHTML = fill(shown.length === 1 ? 'list.sum1' : 'list.sum', { n: big('sShown', num(shown.length)), a: big('sArea', num(groundArea(shown))) }) + '. ' +
      (checked ? fill('list.checked', { c: big('sChecked', num(checked)), t: num(set.length), p: big('sAcc', Math.round(real / checked * 100) + '%') }) : '');
    $('listSum').hidden = !set.length;
    $('filterCount').hidden = !on;
    $('filterCount').textContent = on;
    $('filterClear').hidden = !on;
  }
  // far out: one badge for each area, with its number of alerts
  function renderBadges(shown) {
    badgeLayer.clearLayers();
    watchZones.forEach(function (z) {
      var n = shown.filter(function (f) { return f.properties.zone === z.zone; }).length, b = z.bbox;
      if (!n) return;
      var m = L.marker([(b[1] + b[3]) / 2, (b[0] + b[2]) / 2], { keyboard: false, icon: L.divIcon({ className: 'area-badge', iconSize: null,
        html: '<button type="button" aria-label="' + esc(t('badge.go', { n: num(n), z: zoneName(z.zone) })) + '"><b>' + num(n) + '</b><span dir="auto">' + esc(zoneName(z.zone)) + '<small>' + num(watchedKm2(z)) + ' ' + esc(t('unit.km2')) + '</small></span></button>' }) }).addTo(badgeLayer);
      var btn = m.getElement().firstElementChild;
      L.DomEvent.disableClickPropagation(btn);
      btn.addEventListener('click', function () {
        if (!$('mapGuide').hidden) showGuide(false);
        zoneSel = z.zone;
        renderAlerts(false);
        var o = fitRoom(alertLayer.getBounds());
        o.maxZoom = 14;
        if (calm()) map.fitBounds(alertLayer.getBounds(), o); else { o.duration = 0.9; fly(alertLayer.getBounds(), o); }
      });
    });
  }
  // The switch "Only places worth a visit": how many alerts it leaves, and what it hides
  function renderVisit() {
    var box = $('visitBox'), left = 0, allowed = 0, other = 0;
    features.forEach(function (f) { if (worthVisit(f.properties)) left++; else if (permitted(f.properties)) allowed++; else other++; });
    box.hidden = view !== 'latest' || !features.length;
    $('visitCount').textContent = num(left);
    $('visitNote').textContent = $('visitOnly').checked ? t('visit.hidden', { n: num(allowed + other), p: num(allowed), f: num(other) }) : t('visit.help');
    $('planRoute').hidden = !left;
    $('planRoute').setAttribute('aria-pressed', routeOn ? 'true' : 'false');
    $('planRoute').classList.toggle('quiet', routeOn);
    $('planRouteText').textContent = t(routeOn ? 'route.hide' : 'route.btn');
  }
  function renderHistBars() {
    var on = view === 'history' && !!pastAlerts.length;
    $('histBox').hidden = !on;
    if (!on) return;
    var counts = yearCounts(filtered('year'));
    $('histBars').innerHTML = yearBars(counts, most(counts));
  }
  function setYearCompare(y) {
    // closest yearly mosaic before the change, and the mosaic of the year itself (or today's imagery)
    var before = EOX_YEARS.filter(function (x) { return x <= y - 1; });
    leftSel.value = 'eox-' + (before.length ? before[before.length - 1] : EOX_YEARS[0]);
    rightSel.value = EOX_YEARS.indexOf(y) >= 0 ? 'eox-' + y : 'esri';
  }
  // First visit to the map: three short steps, until "Got it" or the first alert opened
  var GUIDE_KEY = 'ds-map-guide';
  function guideSeen() { try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch (e) { return true; } }
  function showGuide(on) {
    $('mapGuide').hidden = !on;
    if (!on) { try { localStorage.setItem(GUIDE_KEY, '1'); } catch (e) {} }
  }
  $('mapGuideOk').addEventListener('click', function () { showGuide(false); });
  // "Show me an example": a real alert the team has checked. If the chosen one ever leaves the map, the strongest like it.
  $('mapGuideEx').addEventListener('click', function () {
    var best = example(CONFIG.EXAMPLE, function (p, id) { return verdictOf(id) === 'real' && worthVisit(p); });
    showGuide(false);
    if (best) { if (filtered().indexOf(best) < 0) { clearFilters(); zoneSel = statusSel = ''; renderAlerts(false); } showAlert(best, 'list'); return; }
    pendingFocus = dataLoaded ? '' : CONFIG.EXAMPLE;
    tryFocus();
  });
  $('mapGuideOpen').addEventListener('click', function () {
    showGuide(true);
    toMapTop();
  });
  // Move the map to an alert or an area: a short flight when it is far, one step when the pictures to compare need it.
  // Leaflet ignores a new view while a zoom is still running, so wait for that first.
  // opt: { below, top: how much of the map's lower and upper part is covered, still: no flight }
  function goTo(bounds, opt) {
    if (map._animatingZoom) { map.once('zoomend', function () { goTo(bounds, opt); }); return; }
    opt = opt || {};
    var o = { maxZoom: Math.min(16, map.getMaxZoom()), paddingTopLeft: [16, opt.top || (opt.below ? 14 : 58)], paddingBottomRight: [16, 16 + (opt.below || 0)] };
    if (opt.still || calm()) { o.animate = false; map.fitBounds(bounds, o); return; }
    o.duration = 0.9;
    fly(bounds, o);
  }
  // On the way to a place Leaflet only stretches the lines that are drawn on the map, so a thin ring grows into a thick
  // one. They hide while the map flies, and fade in when it is there (or after 1.4 seconds, if a finger stopped it).
  function fly(bounds, o) {
    var el = map.getContainer(), there = function () { clearTimeout(flyTimer); map.off('moveend', there); el.classList.remove('flying'); };
    if (map._stop) map._stop();
    clearTimeout(flyTimer);
    el.classList.add('flying');
    map.on('moveend', there);
    flyTimer = setTimeout(there, 1400);
    map.flyToBounds(bounds, o);
  }
  function compareOnMap(id) {
    var cf = findById(id), zp = cf ? zonePair(cf.properties) : null;
    if (!cf) return;
    if (Number(cf.properties.year)) setYearCompare(Number(cf.properties.year));
    else if (zp) { leftSel.value = 'ov-' + zp.Before.i; rightSel.value = 'ov-' + zp.After.i; }
    map.stop();
    toggle.checked = true;
    // the pictures to compare stop at zoom 15. Go there in one step: a zoom that is only about to start would undo goTo().
    if (map.getZoom() > CMP_MAX_ZOOM) map.setZoom(CMP_MAX_ZOOM, { animate: false });
    cmpMode = calm() ? 'slide' : 'flicker';
    setCompareLayers();
    setCmpMode(cmpMode);
    goTo(ringOf(cf).box, narrow() ? { still: true, top: $('compareBar').offsetHeight + 24, below: 116 } : { still: true });
    toMapTop();
  }
  function stopCompare() {
    toggle.checked = false;
    setCompareLayers();
    if (openFeature) goTo(ringOf(openFeature).box, { below: splitView() });
  }

  // ---- The before/after viewer: an alert's two pictures, large, flicking between them ----
  var sv = null;   // { el, timer, opener, id } while it is open
  function openSnapView(id, opener) {
    var f = findById(id), sp = f ? snapParts(f.properties, f) : null;
    if (!sp) return;
    closeSnapView(true);
    var p = f.properties, el = document.createElement('div');
    el.className = 'snapview';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'svTitle');
    el.dir = lang === 'ar' ? 'rtl' : 'ltr';
    el.innerHTML = '<div class="sv-box">' +
      '<div class="sv-head"><h3 id="svTitle" aria-level="2">' + esc(t('sv.title')) + ' · ' + esc(zoneName(p.zone) || 'Al Dhafra') + '</h3>' +
      '<button type="button" class="sv-x" data-sv="close" aria-label="' + esc(t('sv.close')) + '">×</button></div>' +
      '<div class="sv-frame">' + snapPic(sp, 'Before', ' sv-pic') + snapPic(sp, 'After', ' sv-pic') + (sp.Latest ? snapPic(sp, 'Latest', ' sv-pic') : '') + '</div>' +
      '<div class="sv-modes" role="group" aria-label="' + esc(t('sv.title')) + '">' +
      [['flick', 'sv.flick'], ['Before', 'sv.before'], ['After', 'sv.after']].concat(sp.Latest ? [['Latest', 'sv.latest']] : []).map(function (m) {
        return '<button type="button" class="btn quiet sm" data-sv="mode" data-v="' + m[0] + '" aria-pressed="false">' + esc(t(m[1])) + '</button>';
      }).join('') + '</div>' +
      '<p class="sv-hint" data-latest="' + (sp.Latest ? esc(t('sv.latestHint', { d: dayName(sp.Latest.day) })) : '') + '">' + esc(t('sv.hint')) + '</p>' +
      '<p class="sv-dates">' + esc(t('pop.before')) + ': ' + periodHtml(p.before_period) + ' · ' +
      esc(t('pop.after')) + ': ' + periodHtml(p.after_period) + '</p>' +
      '<div class="sv-actions"><button type="button" class="btn sm" data-sv="map">' + esc(t('sv.map')) + '</button></div>' +
      '</div>';
    document.body.appendChild(el);
    sv = { el: el, timer: null, opener: opener || null, id: id };
    setSvMode(calm() ? 'After' : 'flick');
    el.querySelector('.sv-x').focus();
  }
  function setSvMode(m) {
    if (!sv) return;
    clearInterval(sv.timer);
    sv.timer = null;
    sv.mode = m;
    var hint = sv.el.querySelector('.sv-hint');
    hint.textContent = m === 'Latest' ? hint.getAttribute('data-latest') : t('sv.hint');
    var pics = sv.el.querySelectorAll('.sv-pic');
    sv.el.querySelectorAll('[data-sv=mode]').forEach(function (x) {
      var on = x.getAttribute('data-v') === m;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    function show(side) { pics.forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-side') === side); }); }
    if (m !== 'flick') { show(m); return; }
    var side = 'Before';
    show(side);
    sv.timer = setInterval(function () { side = side === 'Before' ? 'After' : 'Before'; show(side); }, 900);
  }
  function closeSnapView(quiet) {
    if (!sv) return;
    clearInterval(sv.timer);
    sv.el.remove();
    var o = sv.opener;
    sv = null;
    if (!quiet && o && document.body.contains(o)) o.focus();
  }
  document.addEventListener('click', function (e) {
    if (!sv) return;
    if (e.target === sv.el) { closeSnapView(); return; }   // the dark area around the box
    var x = e.target.closest ? e.target.closest('[data-sv]') : null;
    if (!x || !sv.el.contains(x)) return;
    var what = x.getAttribute('data-sv');
    if (what === 'close') closeSnapView();
    else if (what === 'mode') setSvMode(x.getAttribute('data-v'));
    else if (what === 'copy') copyCallWords(x);
    else if (what === 'map') { var id = sv.id; closeSnapView(true); compareOnMap(id); }
  });
  document.addEventListener('keydown', function (e) {
    if (!sv) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSnapView(); return; }
    if (e.key !== 'Tab') return;
    // keep the keyboard inside the viewer while it is open
    var f = sv.el.querySelectorAll('button, a[href]'), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  window.addEventListener('hashchange', function () { closeSnapView(true); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!b || !map) return;
    var id = b.getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'compare') { if (toggle.checked && $('detail').contains(b)) stopCompare(); else compareOnMap(id); return; }
    if (act === 'snapview') { openSnapView(id, b); return; }
    if (act === 'call') { openCallCard(id, b); return; }
    if (act === 'report' || act === 'saw') {
      var parts = id.split(','), af = findById(id);
      pendingPin = [Number(parts[0]), Number(parts[1])];
      pendingAbout = {
        id: id, kind: act === 'saw' ? b.getAttribute('data-v') : '',
        zone: af ? af.properties.zone || '' : '', year: af ? af.properties.year || '' : ''
      };
      location.hash = '#report';
      return;
    }
    if (act === 'share') { shareAlert(id, b); return; }
    if (act === 'label' || act === 'real' || act === 'false' || act === 'clear' || act === 'permit') reloadLocalChecks();
    if (act === 'permit') {
      if (verdictOf(id) !== 'real') return;
      var was = markedPermit(id);
      if (!hasOwn(verdicts, id)) {   // a published check becomes this device's
        verdicts[id] = 'real';
        if (pubLabels[id] !== undefined) labels[id] = pubLabels[id];
      }
      if (was) delete permits[id]; else permits[id] = 1;
      saveVerdicts(); saveLabels(); savePermits();
      renderAlerts(false);   // the details stay open and show the change
      renderStats();
      return;
    }
    if (act === 'label') {
      if (!hasOwn(verdicts, id) && pubPermits[id]) permits[id] = 1;
      if (!hasOwn(verdicts, id)) verdicts[id] = verdictOf(id) || 'real';   // a published check becomes this device's
      labels[id] = Number(b.getAttribute('data-v'));
      saveVerdicts();
      saveLabels();
      savePermits();
      renderAlerts(false);
      renderStats();
      return;
    }
    if (act !== 'real' && act !== 'false' && act !== 'clear') return;
    if (act === 'clear') {
      delete labels[id];
      delete permits[id];
      if (pubVerdicts[id]) verdicts[id] = ''; else delete verdicts[id];   // '' hides the published check on this device
    } else {
      if (act === 'real' && !hasOwn(verdicts, id) && pubLabels[id] !== undefined) labels[id] = pubLabels[id];
      if (act === 'real' && !hasOwn(verdicts, id) && pubPermits[id]) permits[id] = 1;
      verdicts[id] = act;
      if (act === 'false') delete permits[id];
      if (act === 'false') labels[id] = 3;
      else if (labels[id] === 3) delete labels[id];
    }
    saveVerdicts();
    saveLabels();
    savePermits();
    renderAlerts(false);   // the details stay open, so the team can pick the type
    renderStats();
  });

  // Share an alert with a landowner or an inspector: the phone's share menu, or copy the text.
  function shareAlert(id, btn) {
    var f = findById(id);
    if (!f) return;
    var p = f.properties, lat = Number(p.lat).toFixed(5), lon = Number(p.lon).toFixed(5);
    var link = location.href.split('#')[0] + '#map/' + id;
    var text = t('share.text', {
      type: typeName(shownType(p)), area: num(p.area_m2), zone: zoneName(p.zone) || 'Al Dhafra',
      after: String(p.after_period || '-').replace(' to ', ' – '), loc: lat + ', ' + lon
    }) + '\nhttps://www.google.com/maps?q=' + lat + ',' + lon;
    function showText() {
      var box = document.createElement('textarea');
      box.readOnly = true; box.className = 'share-text'; box.rows = 5;
      box.value = text + '\n' + link;
      var holder = btn.parentNode;
      var old = holder.parentNode.querySelector('.share-text');
      if (old) old.remove();
      holder.parentNode.insertBefore(box, holder.nextSibling);
      box.focus(); box.select();
    }
    function copy() {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { showText(); return; }
      navigator.clipboard.writeText(text + '\n' + link).then(function () {
        btn.textContent = t('pop.copied');
        setTimeout(function () { btn.textContent = t('pop.share'); }, 2000);
      }, showText);
    }
    if (navigator.share) {
      navigator.share({ title: t('brand'), text: text, url: link }).catch(function (e) { if (!e || e.name !== 'AbortError') copy(); });
    } else copy();
  }

  ['fType', 'fYear'].forEach(function (id) { $(id).addEventListener('change', function () { renderAlerts(true); }); });
  $('viewSeg').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-view]') : null;
    if (!b || b.getAttribute('data-view') === view) return;
    view = b.getAttribute('data-view');
    statusSel = '';
    stopRoute();
    fillFilters();
    renderAlerts(true);
  });
  $('visitOnly').addEventListener('change', function () {
    if (!this.checked) { visitWas = false; stopRoute(); }   // a route goes through the places worth a visit only
    if (this.checked && (statusSel === 'false' || statusSel === 'sand' || statusSel === 'permit')) statusSel = '';
    renderAlerts(true);
  });
  // A permit map from an authority: areas or lines in a GeoJSON or KML file, kept on this device only
  $('permitInput').addEventListener('change', function (e) {
    var file = e.target.files[0], input = this;
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result), data = null;
      try { data = /^\s*</.test(text) ? kmlToGeo(text) : JSON.parse(text); } catch (err) { data = null; }
      input.value = '';
      if (!readPermits(data).length) { $('toolsNote').textContent = t('tools.permitFail'); return; }
      setPermits(data);
      var inside = features.filter(function (f) { return permitArea(f.properties); }).length;
      $('toolsNote').textContent = t('tools.permitDone', { n: num(permitAreas.length), m: num(inside) });
    };
    reader.readAsText(file);
  });
  $('fConf').addEventListener('input', function () { $('fConfVal').textContent = this.value; renderAlerts(false); });
  $('fileInput').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    e.target.value = '';   // so the same file can be chosen again
    reader.onload = function () { try { loadFailed = false; setData(JSON.parse(reader.result)); } catch (err) { $('list').innerHTML = '<div class="empty">' + esc(t('tools.loadFail')) + '</div>'; } };
    reader.readAsText(file);
  });
  function downloadFile(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  $('dlList').addEventListener('click', function () {
    var base = location.href.split('#')[0];
    var rows = [['csv.zone', 'csv.type', 'csv.status', 'csv.area', 'csv.conf', 'csv.seen', 'csv.lat', 'csv.lon', 'csv.maps', 'csv.link'].map(function (k) { return t(k); })];
    shownList().forEach(function (f) {
      var p = f.properties, lat = Number(p.lat).toFixed(5), lon = Number(p.lon).toFixed(5);
      rows.push([zoneName(p.zone) || 'Al Dhafra', typeName(shownType(p)), statusText(p), Math.round(Number(p.area_m2) || 0), conf(p),
        p.year || alertDate(p), lat, lon, 'https://www.google.com/maps?q=' + lat + ',' + lon, base + '#map/' + idOf(p)]);
    });
    // the byte-order mark lets Excel read Arabic names correctly
    var csv = '\ufeff' + rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    downloadFile('desert-sentinel-alerts.csv', csv, 'text/csv;charset=utf-8');
  });
  $('list').addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-retry]')) loadAlerts(); });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-reload]')) location.reload(); });
  $('downloadCsv').addEventListener('click', function () {
    var rows = [['set', 'year', 'zone', 'ai_type', 'verdict', 'team_type', 'area_m2', 'confidence', 'lat', 'lon', 'before_period', 'after_period', 'probably_permitted']];
    [['latest', features], ['past', pastAlerts]].forEach(function (pair) {
      pair[1].forEach(function (f) {
        var p = f.properties, id = idOf(p), k = labelOf(id);
        rows.push([pair[0], p.year || '', p.zone, typeKey(p), verdictOf(id) || 'not checked', k === undefined ? '' : CLASS_KEYS[k],
          p.area_m2, p.confidence, p.lat, p.lon, p.before_period, p.after_period, permitted(p) ? 'yes' : '']);
      });
    });
    var csv = rows.map(function (r) { return r.map(function (v) { return '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    downloadFile('desert_sentinel_accuracy.csv', csv, 'text/csv');
  });
  $('downloadTraining').addEventListener('click', function () {
    var out = [], seen = {};
    features.concat(pastAlerts).forEach(function (f) {
      var p = f.properties, id = idOf(p), k = labelOf(id);
      if (k === undefined || !verdictOf(id)) return;
      var key = id + '|' + (p.before_period || '') + '|' + (p.after_period || '');
      if (seen[key]) return;
      seen[key] = true;
      out.push({ type: 'Feature', geometry: f.geometry, properties: {
        'class': k, label: CLASS_KEYS[k], zone: p.zone || '', before_period: p.before_period || '', after_period: p.after_period || '' } });
    });
    var note = $('toolsNote');
    if (!out.length) { note.textContent = t('tools.trainingNone'); return; }
    downloadFile('training.geojson', JSON.stringify({ type: 'FeatureCollection', features: out }), 'application/geo+json');
    note.textContent = t('tools.trainingDone', { n: num(out.length) });
  });
  // Publish the team's checks: this file goes in data/checks.json, so everyone (and the judges) sees them.
  $('downloadChecks').addEventListener('click', function () {
    var ids = {}, out = {}, n = 0;
    Object.keys(pubVerdicts).concat(Object.keys(verdicts)).forEach(function (id) { ids[id] = true; });
    Object.keys(ids).sort().forEach(function (id) {
      var v = verdictOf(id);
      if (v !== 'real' && v !== 'false') return;
      var c = { verdict: v }, k = labelOf(id);
      if (v === 'real' && k !== undefined && k !== 3) c.type = CLASS_KEYS[k];
      if (markedPermit(id)) c.permitted = true;
      out[id] = c;
      n++;
    });
    var note = $('toolsNote');
    if (!n) { note.textContent = t('tools.checksNone'); return; }
    var d = new Date();
    var day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    downloadFile('checks.json', JSON.stringify({ updated: day, checks: out }, null, 1), 'application/json');
    note.textContent = t('tools.checksDone', { n: num(n) });
  });

  // ---------------- report ----------------
  var repMap = null, pin = null, pinLatLng = null, pendingPin = null;
  var about = null, pendingAbout = null;   // the alert a report is about, when it was started from that alert's box
  function initRepMap() {
    if (!window.L) noMapLib('repMap');
    else if (!repMap) {
      repMap = L.map('repMap', { maxZoom: MAX_ZOOM }).setView([23.4, 53.75], 8);
      L.tileLayer(ESRI_URL, { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: ESRI_ATTR }).addTo(repMap);
      repMap.createPane('basePane').style.zIndex = 150;
      basePics().addTo(repMap);
      repMap.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng, false); });
      nameControls();
    }
    if (pendingAbout && !$('repReady').hidden) newReport();   // the last report is finished, so this is a new one
    if (pendingPin) { setPin(pendingPin[0], pendingPin[1], true); pendingPin = null; }
    if (pendingAbout) { setAbout(pendingAbout); pendingAbout = null; }
  }
  function setAbout(a) {
    about = a && a.id ? a : null;
    // a new alert: start with the choice made in its box (or none)
    if (about) document.querySelectorAll('input[name=kind]').forEach(function (r) { r.checked = r.value === about.kind; });
    renderAbout();
  }
  function renderAbout() {
    $('repAbout').hidden = !about;
    $('kindNone').hidden = !about;   // "No damage here" and "cleared" only make sense about an alert
    $('kindCleared').hidden = !about;
    if (!about) {
      document.querySelectorAll('input[name=kind][value=none], input[name=kind][value=cleared]').forEach(function (r) { r.checked = false; });
      return;
    }
    var bits = [];
    if (about.zone) bits.push(esc(zoneName(about.zone)));
    if (about.year) bits.push(esc(about.year));
    bits.push('<bdi dir="ltr" style="white-space:nowrap">' + esc(about.id.replace(',', ', ')) + '</bdi>');
    $('repAboutWhere').innerHTML = bits.join(' · ');
  }
  $('repAboutClear').addEventListener('click', function () { setAbout(null); });
  function setPin(lat, lon, zoom) {
    pinLatLng = [lat, lon];
    if (repMap) {
      if (pin) pin.setLatLng(pinLatLng);
      else pin = L.circleMarker(pinLatLng, { radius: 10, color: '#c62828', weight: 3, fillColor: '#e53935', fillOpacity: 0.6 }).addTo(repMap);
      if (zoom) repMap.setView(pinLatLng, 14);
    }
    renderPinInfo();
    $('repErr').textContent = '';
  }
  function renderPinInfo() {
    $('pinInfo').textContent = pinLatLng ? t('rep.pinned') + ' ' + pinLatLng[0].toFixed(5) + ', ' + pinLatLng[1].toFixed(5) : '';
  }
  $('useLoc').addEventListener('click', function () {
    if (!navigator.geolocation) { $('repErr').textContent = t('rep.locFail'); return; }
    navigator.geolocation.getCurrentPosition(
      function (pos) { setPin(pos.coords.latitude, pos.coords.longitude, true); },
      function () { $('repErr').textContent = t('rep.locFail'); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
  (function () {
    var d = new Date();
    $('repDate').value = $('repDate').max = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  })();

  $('repForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var kindEl = document.querySelector('input[name=kind]:checked');
    var place = $('repPlace').value.trim();
    if (!kindEl) { $('repErr').textContent = t('rep.needType'); return; }
    if (!pinLatLng && !place) { $('repErr').textContent = t('rep.needLoc'); return; }
    $('repErr').textContent = '';
    var lines = [t('msg.header')];
    if (about) {
      lines.push(t('msg.alert') + ': ' + about.id.replace(',', ', ') + (about.year ? ' (' + about.year + ')' : ''));
      lines.push(location.href.split('#')[0] + '#map/' + about.id);
    }
    lines.push(t('msg.type') + ': ' + t('rep.o.' + kindEl.value));
    if (pinLatLng) {
      lines.push(t('msg.location') + ': ' + pinLatLng[0].toFixed(5) + ', ' + pinLatLng[1].toFixed(5));
      lines.push('https://www.google.com/maps?q=' + pinLatLng[0].toFixed(5) + ',' + pinLatLng[1].toFixed(5));
    }
    if (place) lines.push(t('msg.place') + ': ' + place);
    if ($('repDate').value) lines.push(t('msg.date') + ': ' + $('repDate').value);
    var details = $('repDetails').value.trim();
    if (details) lines.push(t('msg.details') + ': ' + details);
    var text = lines.join('\n');
    $('repText').textContent = text;

    var wa = $('waLink'), fl = $('formLink');
    var digits = CONFIG.WHATSAPP_NUMBER.replace(/\D/g, '');
    wa.hidden = !digits;
    if (digits) wa.href = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
    fl.hidden = !CONFIG.REPORT_FORM_URL;
    if (CONFIG.REPORT_FORM_URL) fl.href = CONFIG.REPORT_FORM_URL;
    $('repNote').textContent = digits ? t('rep.photoNote') : (CONFIG.REPORT_FORM_URL ? t('rep.formHint') : t('rep.noChannel'));
    $('repForm').hidden = true;
    $('repReady').hidden = false;
    $('repReady').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('formLink').addEventListener('click', function () {
    // opening the form copies the report too, so people only need to paste it
    var text = $('repText').textContent;
    try {
      navigator.clipboard.writeText(text).then(function () { $('repNote').textContent = t('rep.formCopied'); }, function () {});
    } catch (err) {}
  });
  $('copyBtn').addEventListener('click', function () {
    var btn = this, text = $('repText').textContent;
    function done() { btn.textContent = t('rep.copied'); setTimeout(function () { btn.textContent = t('rep.copy'); }, 1800); }
    try {
      navigator.clipboard.writeText(text).then(done, function () { selectText(); });
    } catch (err) { selectText(); }
  });
  function selectText() {
    var r = document.createRange();
    r.selectNodeContents($('repText'));
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  $('againBtn').addEventListener('click', newReport);
  function newReport() {
    $('repForm').reset();
    setAbout(null);
    pinLatLng = null;
    if (pin) { repMap.removeLayer(pin); pin = null; }
    renderPinInfo();
    $('repReady').hidden = true;
    $('repForm').hidden = false;
    $('repErr').textContent = '';
    var d = new Date();
    $('repDate').value = $('repDate').max = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // ---------------- get alerts: install the app ----------------
  var installEvent = null;
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function deviceKind() {
    if (isIOS()) return 'ios';
    return /android/i.test(navigator.userAgent) ? 'android' : 'desktop';
  }
  var justInstalled = false;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvent = e; renderInstall(); });
  window.addEventListener('appinstalled', function () { installEvent = null; justInstalled = true; renderInstall(); });
  // the buttons people need to find, drawn small inside the steps
  var STEP_ICONS = {
    share: '<svg class="step-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>',
    dots: '<svg class="step-ic" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
    install: '<svg class="step-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 7v6M9 10l3 3 3-3M8 20h8"/></svg>'
  };
  var STEP_COUNT = { ios: 4, android: 3, desktop: 2 };
  function installSteps(kind) {
    var out = [];
    for (var i = 1; i <= STEP_COUNT[kind]; i++) {
      out.push('<li>' + esc(t('al.' + kind + '.' + i)).replace(/\{(share|dots|install)\}/g, function (m, k) { return STEP_ICONS[k]; }) + '</li>');
    }
    return '<ol class="how-steps">' + out.join('') + '</ol>';
  }
  function renderInstall() {
    var standalone = isStandalone(), done = standalone || justInstalled;
    $('installBtn').hidden = done;
    $('installedNote').hidden = !done;
    $('installedNote').textContent = done ? '✓ ' + t(standalone ? 'al.installedHere' : 'al.installedDone') : '';
    if (done) $('installHow').hidden = true;
    // install steps for this device first, the others under "Using a different device?"
    var kind = deviceKind();
    var others = ['ios', 'android', 'desktop'].filter(function (k) { return k !== kind; });
    $('installHowMain').innerHTML = installSteps(kind);
    $('installHowOther').innerHTML = others.map(function (k) { return '<li><b>' + esc(t('al.dev.' + k)) + '</b>' + installSteps(k) + '</li>'; }).join('');
    // iPhone has no install button for websites, so its steps show straight away
    if (kind === 'ios' && !done) { $('installBtn').hidden = true; $('installHow').hidden = false; }
  }
  $('installBtn').addEventListener('click', function () {
    if (installEvent) {
      // browsers that support it (Chrome, Edge, Samsung Internet) show their own install box
      var ev = installEvent;
      installEvent = null;
      ev.prompt();
      ev.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') justInstalled = true;
        renderInstall();
      }, function () { renderInstall(); });
      return;
    }
    // everywhere else (Safari on iPhone, Firefox, Brave...): show the steps for this device
    var how = $('installHow');
    how.hidden = false;
    try { how.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  });

  // ---------------- get alerts: areas and notifications ----------------
  var OS = null;          // OneSignal, once loaded
  var osFailed = false;   // OneSignal could not load (no signal, or blocked by an ad blocker)
  var AREA_KEY = 'ds-areas';
  var savedNow = false;  // areas saved on this visit (shown while alerts are still being set up)
  function zoneTag(z) { return 'zone_' + String(z).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
  function allZones() {
    var zones = {};
    CONFIG.ZONES.forEach(function (z) { zones[z] = true; });
    watchZones.forEach(function (z) { zones[z.zone] = true; });
    features.forEach(function (f) { if (f.properties.zone) zones[f.properties.zone] = true; });
    return Object.keys(zones);
  }
  function savedAreas() {
    try {
      var v = JSON.parse(localStorage.getItem(AREA_KEY) || '[]');
      return Array.isArray(v) ? v.map(String) : [];
    } catch (e) { return []; }
  }
  function renderAreas() {
    var box = $('areaChoices'), chosen = {};
    var current = box.querySelectorAll('input:checked');
    var list = current.length ? Array.prototype.map.call(current, function (i) { return i.value; }) : savedAreas();
    list.forEach(function (v) { chosen[v] = true; });
    var opts = [{ v: '*', label: t('al.all'), sub: t('al.allSub') }].concat(allZones().map(function (z) {
      var w = watchZones.filter(function (x) { return x.zone === z; })[0];
      return { v: z, label: zoneName(z), sub: w ? t('al.zoneSub', { n: num(watchedKm2(w)) }) : '' };
    }));
    box.innerHTML = opts.map(function (o) {
      return '<label class="choice area"><input type="checkbox" value="' + esc(o.v) + '"' + (chosen[o.v] ? ' checked' : '') + '>' +
        '<span class="ch"><b dir="auto">' + esc(o.label) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span></label>';
    }).join('');
  }
  $('areaChoices').addEventListener('change', function (e) {
    var all = this.querySelector('input[value="*"]');
    if (e.target === all && all.checked) {
      this.querySelectorAll('input:not([value="*"])').forEach(function (i) { i.checked = false; });
    } else if (e.target !== all && e.target.checked) {
      all.checked = false;
    }
    $('pushErr').textContent = '';
  });
  function chosenAreas() {
    return Array.prototype.map.call($('areaChoices').querySelectorAll('input:checked'), function (i) { return i.value; });
  }
  function areaNames(list) {
    return list.map(function (v) { return v === '*' ? t('al.all') : zoneName(v); }).join(lang === 'ar' ? '، ' : ', ');
  }
  function pushOn() { return !!(OS && OS.User.PushSubscription.optedIn); }
  function renderPush() {
    var on = pushOn();
    $('pushOff').hidden = !on;
    $('pushOn').textContent = on ? t('al.save') : t('al.on');
    var st = $('pushStatus'), saved = savedAreas();
    st.classList.remove('ok-text');
    if (!CONFIG.ONESIGNAL_APP_ID) {
      st.textContent = savedNow && saved.length ? t('al.savedSoon', { z: areaNames(saved) }) : t('al.soon');
      return;
    }
    if (!OS) { st.textContent = osFailed ? t('al.loadFail') : ''; return; }
    if (on && saved.length) {
      st.textContent = '✓ ' + t('al.statusOn', { z: areaNames(saved) });
      st.classList.add('ok-text');
    } else {
      st.textContent = t(!on && permNow() === 'denied' ? 'al.denied' : 'al.statusOff');
    }
  }
  function sendTags(list) {
    var add = { lang: lang }, remove = [];
    if (list.indexOf('*') >= 0) add.all = '1'; else remove.push('all');
    allZones().forEach(function (z) {
      if (list.indexOf(z) >= 0) add[zoneTag(z)] = '1'; else remove.push(zoneTag(z));
    });
    OS.User.addTags(add);
    if (remove.length) OS.User.removeTags(remove);
  }
  $('pushOn').addEventListener('click', function () {
    var err = $('pushErr'), list = chosenAreas();
    err.textContent = '';
    if (!list.length) { err.textContent = t('al.needArea'); return; }
    try { localStorage.setItem(AREA_KEY, JSON.stringify(list)); } catch (e) {}
    savedNow = true;
    if (!CONFIG.ONESIGNAL_APP_ID) { renderPush(); return; }
    if (isIOS() && !isStandalone()) {
      // iPhone sends alerts only to the app on the home screen, not to Safari
      err.textContent = t('al.iosFirst');
      $('installHow').hidden = false;
      return;
    }
    if (!OS) { err.textContent = t(osFailed ? 'al.loadFail' : canPush() ? 'al.loading' : 'al.unsupported'); return; }
    if (!OS.Notifications.isPushSupported()) { err.textContent = t('al.unsupported'); return; }
    var perm = permNow(), btn = this, st = $('pushStatus');
    if (perm === 'denied') { renderPush(); return; }   // the status line says how to unblock it
    // Say what is happening at every step: on laptops the browser's question is easy to miss
    // (Edge and Chrome often show it only as a small bell in the address bar).
    btn.disabled = true;
    st.classList.remove('ok-text');
    st.textContent = t(perm === 'granted' ? 'al.connecting' : 'al.asking');
    // asked inside the click, so the browser shows its question
    var asked = perm === 'granted' ? Promise.resolve() : Promise.resolve(OS.Notifications.requestPermission());
    asked.then(function () {
      var now = permNow();
      if (now === 'denied') throw 'denied';
      if (now !== 'granted') throw 'noPrompt';
      st.textContent = t('al.connecting');
      return Promise.resolve(OS.User.PushSubscription.optIn()).then(function () { return waitOptedIn(15000); });
    }).then(function (on) {
      if (!on) throw 'subFail';
      sendTags(list);
    }).catch(function (why) {
      if (why !== 'denied') err.textContent = t(why === 'noPrompt' ? 'al.noPrompt' : 'al.subFail');
    }).then(function () {
      btn.disabled = false;
      renderPush();
    });
  });
  function canPush() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  // the browser's own answer: 'granted', 'denied' or 'default' (not asked yet, or the question was closed)
  function permNow() {
    if (window.Notification && Notification.permission) return Notification.permission;
    return OS && OS.Notifications.permission ? 'granted' : 'default';
  }
  // after "Allow", the alert service takes a moment to sign this device up
  function waitOptedIn(ms) {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function poll() {
        if (pushOn()) return resolve(true);
        if (Date.now() - start > ms) return resolve(false);
        setTimeout(poll, 400);
      })();
    });
  }
  $('pushOff').addEventListener('click', function () {
    if (OS) Promise.resolve(OS.User.PushSubscription.optOut()).then(renderPush, renderPush);
  });

  // The message a phone gets when its alerts are turned on. applyLang() keeps it in the page's language.
  var welcome = { title: '', message: '' };
  // The website folder (works for user.github.io/desert-sentinel/ and for a root site).
  var BASE = location.pathname.replace(/[^/]*$/, '');
  // Keep a copy of the app on the device, so it opens with a weak signal or none. OneSignal installs this same file,
  // but only once notifications are allowed, so everyone else gets it from here. One that is already there is left alone.
  // It gets the same address OneSignal would use (with OneSignal's version number), so OneSignal finds its own worker
  // there and doesn't swap it on the next visit.
  function keepCopy() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration(BASE).then(function (r) {
      if (r) return r;
      var el = document.querySelector('script[src*="OneSignalSDK.page"][src*="?v="]'), v = el && /[?&]v=(\w+)/.exec(el.src);
      return navigator.serviceWorker.register('OneSignalSDKWorker.js' + (v ? '?appId=' + CONFIG.ONESIGNAL_APP_ID + '&sdkVersion=' + v[1] : ''), { scope: BASE });
    }).catch(function () {});
  }
  if (CONFIG.ONESIGNAL_APP_ID) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(function (OneSignal) {
      return OneSignal.init({
        appId: CONFIG.ONESIGNAL_APP_ID,
        serviceWorkerPath: BASE.replace(/^\//, '') + 'OneSignalSDK' + 'Worker.js',
        serviceWorkerParam: { scope: BASE },
        welcomeNotification: welcome
      }).then(function () {
        OS = OneSignal;
        OS.User.PushSubscription.addEventListener('change', renderPush);
        renderPush();
        keepCopy();
      }, function () {
        osFailed = true;   // the alert service refused to start: say so instead of "loading"
        renderPush();
        keepCopy();
      });
    });
    var sdk = document.createElement('script');
    sdk.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    sdk.defer = true;
    sdk.onerror = function () {
      osFailed = true;
      renderPush();
      keepCopy();
    };
    document.head.appendChild(sdk);
  } else {
    keepCopy();   // no notifications yet, but the app can still be installed and opens offline
  }
  // On browsers without notifications (Safari on iPhone before the app is on the home screen, the small browsers inside
  // other apps) OneSignal never starts and reports nothing, so don't wait for it.
  setTimeout(keepCopy, 7000);

  // ---------------- start ----------------
  initHero();
  applyLang();
  route();
  getFile('pipeline/config.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setZones);
  getFile('data/checks.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setChecks);
  getFile('data/overlays.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setOverlays);
  getFile('data/permitted.geojson')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setPermits);
  // the past years are a large file: after the page's own pictures, or at once for a link to an alert
  var pastAsked = false;
  function askPast() {
    if (pastAsked) return;
    pastAsked = true;
    getFile('data/history.geojson')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(setHistory);
  }
  if (document.readyState === 'complete' || current === 'map') askPast();
  else { window.addEventListener('load', askPast); window.addEventListener('hashchange', askPast); setTimeout(askPast, 2500); }
  loadAlerts();
})();

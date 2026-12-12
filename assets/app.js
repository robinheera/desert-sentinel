/* Desert Sentinel website: pages, language, alert map, reports. */
(function () {
  'use strict';

  // ---------------- settings: fill these in ----------------
  var CONFIG = {
    WHATSAPP_NUMBER: '',       // team WhatsApp in international format, digits only, e.g. 9715XXXXXXXX
    REPORT_FORM_URL: 'https://forms.cloud.microsoft/r/GMkRuJnsJk',       // optional Google Form link for reports
    ONESIGNAL_APP_ID: '81b433cb-94d4-4728-a0cc-7136024d6bb4',      // free app notifications: App ID from onesignal.com (see README)
    ZONES: ['Madinat Zayed outskirts', 'Liwa edge']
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
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace('{' + k + '}', vars[k]); });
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
  function typeName(k) { return t('type.' + k); }
  function $(id) { return document.getElementById(id); }

  // ---------------- data ----------------
  var features = [];
  var dataLoaded = false;
  var lastCheck = '';           // date of the last automatic satellite check (written by pipeline/run_detection.py)
  // Inspector mode: the Real / False alarm buttons and the team's tools show only on devices that
  // opened the site once with #inspector (#inspector-off hides them again). Everyone else sees the
  // team's published checks without the buttons.
  var INSPECTOR_KEY = 'ds-inspector';
  function readInspector() {
    try { return localStorage.getItem(INSPECTOR_KEY) === '1'; } catch (e) { return false; }
  }
  var inspector = readInspector();
  var VERDICT_KEY = 'desertSentinelVerdicts';
  var verdicts = {};
  try { verdicts = JSON.parse(localStorage.getItem(VERDICT_KEY) || '{}'); } catch (e) { verdicts = {}; }
  function saveVerdicts() { try { localStorage.setItem(VERDICT_KEY, JSON.stringify(verdicts)); } catch (e) {} }
  function idOf(p) { return Number(p.lat).toFixed(5) + ',' + Number(p.lon).toFixed(5); }
  function conf(p) { return Math.round((Number(p.confidence) || 0) * 100); }
  function level(p) { var c = conf(p); return c >= 60 ? 'high' : c >= 30 ? 'mid' : 'low'; }

  var pastAlerts = [];          // look-back results (data/history.geojson)
  var view = 'latest';          // 'latest' or 'history'
  var LABEL_KEY = 'desertSentinelLabels';
  var labels = {};              // alert id -> 0 dump, 1 digging, 2 tracks, 3 not damage
  try { labels = JSON.parse(localStorage.getItem(LABEL_KEY) || '{}'); } catch (e) { labels = {}; }
  function saveLabels() { try { localStorage.setItem(LABEL_KEY, JSON.stringify(labels)); } catch (e) {} }
  // Checks saved by another tab of this website are read again before each change and when that tab
  // saves, so a save here never wipes them. Without storage, the copy in memory is the only one, so keep it.
  var canStore = (function () {
    try { localStorage.setItem('ds-test', '1'); localStorage.removeItem('ds-test'); return true; } catch (e) { return false; }
  })();
  function readStored(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || '{}');
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function reloadLocalChecks() {
    if (!canStore) return;
    verdicts = readStored(VERDICT_KEY, verdicts);
    labels = readStored(LABEL_KEY, labels);
  }
  var CLASS_KEYS = ['dump', 'digging', 'tracks', 'natural sand'];
  // Team checks published in data/checks.json, so everyone sees them. A check made on this
  // device replaces the published one for that alert ('' means "cleared on this device").
  var pubVerdicts = {}, pubLabels = {};
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function verdictOf(id) { return hasOwn(verdicts, id) ? (verdicts[id] || '') : (pubVerdicts[id] || ''); }
  function labelOf(id) {
    var l = hasOwn(verdicts, id) ? labels[id] : pubLabels[id];
    if (l === 0 || l === 1 || l === 2 || l === 3) return l;
    return verdictOf(id) === 'false' ? 3 : undefined;
  }
  function setChecks(data) {
    pubVerdicts = {}; pubLabels = {};
    var list = data && data.checks && typeof data.checks === 'object' ? data.checks : {};
    Object.keys(list).forEach(function (id) {
      var c = list[id] || {};
      if (!/^-?\d+\.\d{5},-?\d+\.\d{5}$/.test(id) || (c.verdict !== 'real' && c.verdict !== 'false')) return;
      pubVerdicts[id] = c.verdict;
      var k = CLASS_KEYS.indexOf(c.type);
      if (c.verdict === 'real' && k >= 0 && k <= 2) pubLabels[id] = k;
    });
    renderStats();
    if (map) renderAlerts(false);
  }
  function labelName(k) { return k === 3 ? t('type.notdamage') : typeName(CLASS_KEYS[k]); }
  function cleanFeatures(data) {
    return (data && Array.isArray(data.features))
      ? data.features.filter(function (f) { return f && f.geometry && f.properties && f.properties.lat !== undefined; })
      : [];
  }
  function currentSet() { return view === 'history' ? pastAlerts : features; }
  function findById(id) {
    var list = currentSet();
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
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
    langBtn.textContent = t('lang.switch');
    langBtn.lang = lang === 'ar' ? 'en' : 'ar';
    setTitle();
    $('toolsNote').textContent = '';
    renderStats();
    renderPinInfo();
    renderAbout();
    renderAreas();
    renderInstall();
    renderPush();
    if (map) {
      var keepL = leftSel.value, keepR = rightSel.value;
      fillFilters();
      fillCompareSelects(keepL, keepR);
      setCompareLayers();
      renderZones();
      renderAlerts(false);
    }
  }
  langBtn.addEventListener('click', function () {
    lang = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('ds-lang', lang); } catch (e) {}
    if (pushOn()) OS.User.addTag('lang', lang);
    applyLang();
  });

  // ---------------- pages ----------------
  var ROUTES = ['home', 'map', 'report', 'alerts', 'how', 'about'];
  var current = 'home';
  var nav = $('nav'), menuBtn = $('menuBtn');
  menuBtn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  function setTitle() {
    document.title = current === 'home' ? t('brand') : t('nav.' + current) + ' · ' + t('brand');
  }
  function route() {
    // #map/23.67120,53.65520 opens the map at that alert (links in notifications and shared alerts)
    var parts = (location.hash || '#home').slice(1).split('/');
    var r = parts[0];
    if (r === 'inspector' || r === 'inspector-off') {
      setInspector(r === 'inspector');
      location.replace('#map');
      return;
    }
    if (ROUTES.indexOf(r) < 0) r = 'home';
    if (r === 'map' && parts[1]) {
      try { pendingFocus = decodeURIComponent(parts[1]); } catch (e) { pendingFocus = ''; }
    }
    current = r;
    ROUTES.forEach(function (name) { $('page-' + name).classList.toggle('active', name === r); });
    document.querySelectorAll('[data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === r;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.body.classList.toggle('on-map', r === 'map');
    nav.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
    window.scrollTo(0, 0);
    setTitle();
    if (r === 'map') { initMap(); setTimeout(function () { map.invalidateSize(); updateClip(); tryFocus(); }, 60); }
    if (r === 'report') { initRepMap(); setTimeout(function () { repMap.invalidateSize(); }, 60); }
  }
  window.addEventListener('hashchange', route);
  function showInspector() {
    $('teamTools').hidden = !inspector;
    if (map) renderAlerts(false);
  }
  function setInspector(on) {
    inspector = on;
    try { if (on) localStorage.setItem(INSPECTOR_KEY, '1'); else localStorage.removeItem(INSPECTOR_KEY); } catch (e) {}
    showInspector();
  }
  $('teamTools').hidden = !inspector;
  window.addEventListener('storage', function (e) {
    if (e.key === INSPECTOR_KEY || e.key === null) {
      // inspector mode turned on or off in another tab
      inspector = readInspector();
      showInspector();
      if (e.key !== null) return;
    }
    if (e.key !== null && e.key !== VERDICT_KEY && e.key !== LABEL_KEY) return;
    reloadLocalChecks();
    renderStats();
    if (map) renderAlerts(false);
  });

  // ---------------- home stats ----------------
  function renderHistoryNote() {
    var el = $('hHistory');
    if (!pastAlerts.length) { el.hidden = true; return; }
    var first = '';
    pastAlerts.forEach(function (f) {
      var y = String(f.properties.before_period || '').slice(0, 4);
      if (/^\d{4}$/.test(y) && (!first || y < first)) first = y;
    });
    el.textContent = t('stats.history', { y: first || '2019', n: num(pastAlerts.length) });
    el.hidden = false;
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
  function renderStats() {
    renderHistoryNote();
    renderChecksNote();
    var km2 = watchZones.reduce(function (s, z) { return s + watchedKm2(z); }, 0);
    var last = lastSeen();
    $('hWatched').textContent = km2 ? num(km2) : '–';
    $('hUpdated').textContent = last || '–';
    if (!features.length) {
      // a check that found nothing shows 0; before the first check there is nothing to show yet
      ['hAlerts', 'hArea'].forEach(function (id) { $(id).textContent = lastCheck ? '0' : '–'; });
      $('hNote').textContent = t(lastCheck ? 'stats.noneFound' : 'stats.empty');
      $('hNote').hidden = false;
    } else {
      var area = 0;
      features.forEach(function (f) { area += Number(f.properties.area_m2) || 0; });
      $('hAlerts').textContent = num(features.length);
      $('hArea').textContent = num(area);
      $('hNote').hidden = true;
    }
    renderGlobe(km2, last);
  }

  // ---------------- home globe (drawing in assets/globe.js; these cards show real data only) ----------------
  var globe = null, globeHtml = '';
  var SAT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l4-4 3 3-4 4zM14 20l4-4 3 3-4 4z" fill="#8fd0ca"/>' +
    '<rect x="9" y="9" width="6" height="6" rx="1.5" transform="rotate(45 12 12)" fill="#f4f1ea"/></svg>';
  function initGlobe() {
    var box = $('heroArt'), canvas = $('globe');
    if (!box || !canvas || !window.DSGlobe) return;
    box.classList.add('globe-on');
    try {
      globe = window.DSGlobe.create({ box: box, canvas: canvas, pin: $('gPin'), lon: 53.75, lat: 23.4 });
    } catch (e) { globe = null; }
    if (!globe) box.classList.remove('globe-on');     // keep the drawing instead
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
    // newest alert that the team has not marked as a false alarm
    var best = null, bestDate = '';
    features.forEach(function (f) {
      var p = f.properties;
      if (verdictOf(idOf(p)) === 'false' || !isFinite(Number(p.lat)) || !isFinite(Number(p.lon))) return;
      var d = alertDate(p);
      if (!best || d > bestDate ||
        (d === bestDate && (Number(p.confidence) || 0) > (Number(best.properties.confidence) || 0))) { best = f; bestDate = d; }
    });
    return best;
  }
  function renderGlobe(km2, last) {
    if (!$('gAlertBox')) return;
    $('gKm').textContent = km2 ? num(km2) : '–';
    // \u200E keeps a date like 2026-12-09 in the right order inside Arabic text
    $('gCheck').textContent = last ? t('globe.last', { d: '\u200E' + last }) : t('globe.first');
    var f = newestAlert(), html;
    if (f) {
      var p = f.properties, id = idOf(p), lab = labelOf(id), d = alertDate(p);
      var type = (lab === 0 || lab === 1 || lab === 2) ? typeName(CLASS_KEYS[lab]) : typeName(typeKey(p));
      html = '<a class="g-card g-alert" href="#map/' + id + '">' +
        '<span class="g-thumb" aria-hidden="true">' + alertPhoto(Number(p.lat), Number(p.lon)) + '</span>' +
        '<span class="g-txt">' +
        '<small class="g-kicker">' + esc(t('globe.newest')) + (d ? ' · <span dir="ltr">' + esc(d) + '</span>' : '') + '</small>' +
        '<b>' + esc(type) + '</b>' +
        '<span>' + esc(t('globe.size', { n: num(p.area_m2) })) + ' · ' + esc(zoneName(p.zone) || t('globe.pin')) + '</span>' +
        '<span class="g-go">' + esc(t('globe.open')) + ' <span class="go-arrow">→</span></span>' +
        '<small class="g-src">' + esc(t('globe.photo')) + '</small>' +
        '</span></a>';
    } else {
      html = '<div class="g-card g-alert g-empty">' +
        '<span class="g-thumb" aria-hidden="true">' + SAT_ICON + '</span>' +
        '<span class="g-txt">' +
        '<small class="g-kicker">' + esc(t('globe.newest')) + '</small>' +
        '<b>' + esc(t('globe.none')) + '</b>' +
        '<span>' + esc(lastCheck ? t('globe.noneChecked', { d: '\u200E' + lastCheck }) : t('globe.noneSub')) + '</span>' +
        '</span></div>';
    }
    if (html !== globeHtml) { $('gAlertBox').innerHTML = html; globeHtml = html; }
    if (globe) globe.refresh();
  }

  // ---------------- alert map ----------------
  var map = null, alertLayer, zoneLayer = null, leftTile = null, rightTile = null, layerById = {};
  var openAlertId = null;       // the alert whose box is open, so it stays open when the alerts are redrawn
  var pendingFocus = '';        // alert id from a #map/<id> link, focused once the data is in
  function renderZones() {
    if (!map || !zoneLayer) return;
    zoneLayer.clearLayers();
    watchZones.forEach(function (z) {
      var b = z.bbox;   // [west, south, east, north]
      L.rectangle([[b[1], b[0]], [b[3], b[2]]], { color: '#0b5f63', weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(zoneLayer);
      L.marker([b[3], b[0]], {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'zone-label', iconSize: null,
          html: '<span dir="auto">' + esc(zoneName(z.zone)) + ' · ' + num(watchedKm2(z)) + ' ' + esc(t('unit.km2')) + '</span>' })
      }).addTo(zoneLayer);
    });
    // towns and farm belt: shown in grey, not watched
    skipAreas.forEach(function (a) {
      L.polygon(a.pts.map(function (p) { return [p[1], p[0]]; }), {
        color: '#6b6b6b', weight: 1, dashArray: '3 4', fillColor: '#3a3a3a', fillOpacity: 0.2, interactive: false
      }).addTo(zoneLayer);
    });
    $('skipNote').hidden = $('skipKey').hidden = !skipAreas.length;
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
      if (dataLoaded && histLoaded) { pendingFocus = ''; $('toolsNote').textContent = t('map.notFound'); }
      return;
    }
    pendingFocus = '';
    view = inLatest ? 'latest' : 'history';
    $('fView').value = view;
    // clear the filters, so the alert is on the map
    ['fZone', 'fType', 'fStatus', 'fYear'].forEach(function (id) { $(id).value = ''; });
    $('fConf').value = '0';
    $('fConfVal').textContent = '0';
    fillFilters();
    renderAlerts(false);
    focusAlert(idOf(hit.properties));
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
  var overlays = [];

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
      if (g && g.eachLayer) g.eachLayer(function (l) { if (l.setStyle) l.setStyle({ fillOpacity: on ? 0 : (l.getRadius ? 0.45 : 0.3) }); });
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
    ['sliderWrap', 'divider', 'labelLeft', 'labelRight'].forEach(function (id) { $(id).style.display = on ? 'block' : 'none'; });
    updateClip();
    runFlicker();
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
      $(bid).classList.toggle('on', on);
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
  function reduceMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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

  function initMap() {
    if (map) return;
    map = L.map('map', { maxZoom: MAX_ZOOM }).setView([23.4, 53.75], 9);
    map.createPane('leftPane').style.zIndex = 230;
    map.createPane('rightPane').style.zIndex = 240;
    var base = {
      'Satellite': L.tileLayer(ESRI_URL, { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: ESRI_ATTR }),
      // Esri's street map: unlike OpenStreetMap's own servers, it also loads when the page is opened from a folder
      'Streets': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: 'Map &copy; Esri and its partners' })
    };
    base.Satellite.addTo(map);
    L.control.layers(base, null, { position: 'topright' }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    // phones and tablets: the image credits move under the map, so they never cover the compare slider
    var credit = map.attributionControl && map.attributionControl.getContainer();
    var stacked = window.matchMedia ? window.matchMedia('(max-width: 860px)') : null;
    function placeCredit() {
      if (!credit) return;
      var corner = map.getContainer().querySelector('.leaflet-bottom.leaflet-right');
      if (stacked && stacked.matches) $('mapCredit').appendChild(credit);
      else if (corner) corner.appendChild(credit);
    }
    placeCredit();
    if (stacked && stacked.addEventListener) stacked.addEventListener('change', placeCredit);
    else if (stacked && stacked.addListener) stacked.addListener(placeCredit);
    zoneLayer = L.featureGroup().addTo(map);
    renderZones();
    alertLayer = L.featureGroup().addTo(map);
    map.on('move zoom resize viewreset', updateClip);
    slider.addEventListener('input', updateClip);
    toggle.addEventListener('change', setCompareLayers);
    leftSel.addEventListener('change', setCompareLayers);
    rightSel.addEventListener('change', setCompareLayers);
    buildCompareOptions();
    fillCompareSelects('eox-2019', 'esri');
    fillFilters();
    renderAlerts(true);

    fetch('data/overlays.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (list) {
        if (!Array.isArray(list) || !list.length) return;
        overlays = list.filter(function (o) { return o && o.file && o.bounds; });
        buildCompareOptions();
        var b = overlays.findIndex(function (o) { return /before/i.test(o.label || ''); });
        var a = overlays.findIndex(function (o) { return /after/i.test(o.label || ''); });
        fillCompareSelects(b >= 0 ? 'ov-' + b : 'eox-2019', a >= 0 ? 'ov-' + a : 'esri');
        setCompareLayers();
        renderAlerts(false);   // an alert box that is already open gets its before and after pictures
      })
      .catch(function () {});
  }

  function fillFilters() {
    var zones = {}, types = {}, years = {};
    currentSet().forEach(function (f) {
      if (f.properties.zone) zones[f.properties.zone] = true;
      types[typeKey(f.properties)] = true;
      if (f.properties.year) years[f.properties.year] = true;
    });
    var ySel = $('fYear'), yv = ySel.value;
    ySel.innerHTML = '<option value="">' + esc(t('f.allYears')) + '</option>' + Object.keys(years).sort().map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
    }).join('');
    ySel.value = years[yv] ? yv : '';
    $('yearWrap').hidden = view !== 'history';
    var zSel = $('fZone'), tSel = $('fType'), z = zSel.value, ty = tSel.value;
    zSel.innerHTML = '<option value="">' + esc(t('f.allZones')) + '</option>' + Object.keys(zones).sort().map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(zoneName(v)) + '</option>';
    }).join('');
    tSel.innerHTML = '<option value="">' + esc(t('f.allTypes')) + '</option>' + Object.keys(types).sort().map(function (v) {
      return '<option value="' + esc(v) + '">' + esc(typeName(v)) + '</option>';
    }).join('');
    zSel.value = zones[z] ? z : '';
    tSel.value = types[ty] ? ty : '';
  }

  function filtered(ignoreYear) {
    var zone = $('fZone').value, type = $('fType').value, status = $('fStatus').value, minC = Number($('fConf').value);
    var year = (view === 'history' && !ignoreYear) ? $('fYear').value : '';
    return currentSet().filter(function (f) {
      var p = f.properties, v = verdictOf(idOf(p));
      if (year && String(p.year) !== year) return false;
      if (zone && p.zone !== zone) return false;
      if (type && typeKey(p) !== type) return false;
      if (conf(p) < minC) return false;
      if (status === 'unchecked' && v) return false;
      if ((status === 'real' || status === 'false') && v !== status) return false;
      return true;
    }).sort(function (a, b) { return (b.properties.confidence || 0) - (a.properties.confidence || 0); });
  }
  function colorFor(p) {
    var v = verdictOf(idOf(p));
    if (v === 'real') return '#2e7d32';
    if (v === 'false') return '#9e9e9e';
    return { high: '#c62828', mid: '#e67e22', low: '#c9a00a' }[level(p)];
  }

  // ---------------- before and after pictures in an alert's box ----------------
  // The zone images in data/overlays.json are the Sentinel-2 images of each watch zone before and after.
  // Each box shows the same small piece of both images around the alert, with the alert outlined,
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
  function snapsHtml(p, f) {
    var pair = zonePair(p);
    if (!pair) return '';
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
    // a 4:3 piece of ground around the alert: at least 600 m wide, and 2.6 times the alert's size
    var cy = (minY + maxY) / 2, cx = (minX + maxX) / 2;
    var mLat = 111320, mLon = 111320 * Math.cos(cy * Math.PI / 180);
    var wide = Math.max(600, 2.6 * Math.max((maxX - minX) * mLon, (maxY - minY) * mLat * 4 / 3));
    var dLon = Math.min(wide / mLon, e - w), dLat = Math.min(wide * 0.75 / mLat, n - s);
    var x0 = Math.min(Math.max(cx - dLon / 2, w), e - dLon);     // kept inside the images
    var y1 = Math.max(Math.min(cy + dLat / 2, n), s + dLat);
    function crop(o) {
      var fx = dLon / (o.e - o.w), fy = dLat / (o.nn - o.s);
      var px = fx < 1 ? (x0 - o.w) / (o.e - o.w) / (1 - fx) * 100 : 0;
      var py = fy < 1 ? (o.nn - y1) / (o.nn - o.s) / (1 - fy) * 100 : 0;
      return "background-image:url('data/" + encodeURI(o.o.file) + "');background-size:" + (100 / fx).toFixed(2) + '% ' + (100 / fy).toFixed(2) +
        '%;background-position:' + px.toFixed(3) + '% ' + py.toFixed(3) + '%';
    }
    function sx(x) { return ((x - x0) / dLon * 100).toFixed(2); }
    function sy(y) { return ((y1 - y) / dLat * 100).toFixed(2); }
    // a ring around the alert shows where to look without covering the pixels that changed
    // (sizes in hundredths of the picture's width; the picture is 3/4 as high as it is wide)
    var rx = Math.max(13, (maxX - minX) / dLon * 50 + 5);
    var ry = Math.max(13, (maxY - minY) / dLat * 37.5 + 5) / 0.75;
    var shapes = '<ellipse cx="' + sx(cx) + '" cy="' + sy(cy) + '" rx="' + rx.toFixed(2) + '" ry="' + ry.toFixed(2) + '"/>';
    var svg = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + shapes + '</svg>';
    function one(side) {
      var o = pair[side];
      return '<span class="snap" style="' + esc(crop(o)) + '">' + svg +
        '<span class="snap-label">' + esc(t('cmp.short' + side, { y: o.n.y })) + '</span></span>';
    }
    return '<button class="snaps" type="button" data-act="compare" data-id="' + idOf(p) + '" aria-label="' + esc(t('pop.snapsAria')) + '">' +
      one('Before') + one('After') + '</button>' +
      '<div class="snap-note"><span>' + esc(t('pop.snapNote')) + '</span>' +
      '<button class="snap-cmp" type="button" data-act="compare" data-id="' + idOf(p) + '">' + esc(t('pop.compare')) + '</button></div>';
  }
  function popupHtml(p, f) {
    var id = idOf(p), v = verdictOf(id), lab = labelOf(id);
    var earth = 'https://earth.google.com/web/@' + p.lat + ',' + p.lon + ',300a,1500d,35y,0h,0t,0r';
    var gmaps = 'https://www.google.com/maps/@' + p.lat + ',' + p.lon + ',500m/data=!3m1!1e3';
    var dir = lang === 'ar' ? 'rtl' : 'ltr', snaps = snapsHtml(p, f);
    return '<div dir="' + dir + '" style="text-align:start">' +
      '<b>' + esc(zoneName(p.zone) || 'Al Dhafra') + '</b> <span class="tag">' + esc(typeName(typeKey(p))) + '</span><br>' +
      snaps +
      esc(t('pop.area')) + ': ' + esc(t('pop.about')) + ' ' + num(p.area_m2) + ' m²<br>' +
      esc(t('pop.conf')) + ': ' + conf(p) + '%<br>' +
      esc(t('pop.before')) + ': <span dir="ltr">' + esc(p.before_period || '-') + '</span><br>' +
      esc(t('pop.after')) + ': <span dir="ltr">' + esc(p.after_period || '-') + '</span><br>' +
      '<a href="' + earth + '" target="_blank" rel="noopener">' + esc(t('pop.earth')) + '</a> · ' +
      '<a href="' + gmaps + '" target="_blank" rel="noopener">' + esc(t('pop.gmaps')) + '</a>' +
      '<div class="pop-actions">' +
      // with the pictures, "Compare here" sits under them
      (snaps ? '' : '<button class="btn sm" type="button" data-act="compare" data-id="' + id + '">' + esc(t('pop.compare')) + '</button>') +
      '<button class="btn quiet sm" type="button" data-act="share" data-id="' + id + '">' + esc(t('pop.share')) + '</button>' +
      '<button class="btn quiet sm" type="button" data-act="report" data-id="' + id + '">' + esc(t('pop.report')) + '</button>' +
      '</div>' +
      (inspector ? '<div class="pop-team">' + esc(t('pop.team')) +
      '<div class="pop-actions">' +
      '<button class="btn real sm" type="button" data-act="real" data-id="' + id + '">' + esc(t('pop.real')) + '</button>' +
      '<button class="btn false sm" type="button" data-act="false" data-id="' + id + '">' + esc(t('pop.false')) + '</button>' +
      '<button class="btn quiet sm" type="button" data-act="clear" data-id="' + id + '">' + esc(t('pop.clear')) + '</button>' +
      '</div>' +
      (v === 'real' ? '<div class="pop-what">' + esc(t('pop.what')) + '</div><div class="pop-actions">' +
        [0, 1, 2].map(function (k) {
          return '<button class="btn quiet sm' + (lab === k ? ' on' : '') + '" type="button" data-act="label" data-v="' + k + '" data-id="' + id + '">' + esc(labelName(k)) + '</button>';
        }).join('') + '</div>' : '') +
      (v ? esc(t('pop.marked')) + ': ' + esc(v === 'real' ? t('pop.real') : t('pop.false')) +
        (lab !== undefined ? ' · ' + esc(t('pop.label')) + ': ' + esc(labelName(lab)) : '')
        : esc(t('pop.notChecked'))) +
      '</div>'
      : '<div class="pop-team">' + (v
        ? esc(t('pop.checkedBy')) + ': ' + esc(v === 'real' ? t('pop.real') : t('pop.false')) +
          (v === 'real' && lab !== undefined && lab !== 3 ? ' · ' + esc(labelName(lab)) : '')
        : esc(t('pop.notChecked')) +
          // not checked yet: anyone who has been there can tell the team what is there
          '<div class="pop-what">' + esc(t('pop.seen')) + '</div><div class="pop-actions">' +
          ['dump', 'digging', 'tracks', 'none'].map(function (k) {
            return '<button class="btn quiet sm" type="button" data-act="saw" data-v="' + k + '" data-id="' + id + '">' +
              esc(k === 'none' ? t('pop.seenNone') : typeName(k)) + '</button>';
          }).join('') + '</div>') + '</div>') +
      '</div>';
  }

  function renderAlerts(fit) {
    if (!map) return;
    var reopen = openAlertId;   // clearing the layers closes the box, so open it again afterwards
    alertLayer.clearLayers();
    layerById = {};
    var list = $('list'), shown = filtered(), set = currentSet();
    renderHistBars();
    if (!set.length) list.innerHTML = '<div class="empty">' + esc(t(view === 'history' ? 'list.histEmpty' : 'list.empty')) + '</div>';
    else if (!shown.length) list.innerHTML = '<div class="empty">' + esc(t('list.noMatch')) + '</div>';
    else list.innerHTML = '';

    shown.forEach(function (f) {
      var p = f.properties, id = idOf(p), v = verdictOf(id), c = colorFor(p);
      var layer = L.geoJSON(f, {
        style: { color: c, weight: 3, fillOpacity: toggle.checked ? 0 : 0.3 },
        pointToLayer: function (feat, ll) { return L.circleMarker(ll, { radius: 9, color: c, weight: 3, fillOpacity: toggle.checked ? 0 : 0.45 }); }
      });
      layer.bindPopup(function () { return popupHtml(p, f); }, { maxWidth: 300, maxHeight: Math.max(260, map.getSize().y - 60) });
      layer.on('popupopen', function () { openAlertId = id; });
      layer.on('popupclose', function () { if (openAlertId === id) openAlertId = null; });
      layer.addTo(alertLayer);
      layerById[id] = layer;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'alert-item ' + (v || level(p));
      btn.innerHTML = '<b>' + esc(zoneName(p.zone) || 'Al Dhafra') + '</b><span class="tag">' + esc(typeName(typeKey(p))) + '</span>' +
        '<div class="meta">' + (p.year ? esc(p.year) + ' · ' : '') + num(p.area_m2) + ' m² · ' + esc(t('pop.conf')) + ' ' + conf(p) + '%' +
        (v ? ' · ' + esc(v === 'real' ? t('f.real') : t('f.false')) : '') + '</div>';
      btn.addEventListener('click', function () { focusAlert(id); });
      list.appendChild(btn);
    });

    if (fit && shown.length) map.fitBounds(alertLayer.getBounds(), { maxZoom: 14, padding: [24, 24] });
    else if (fit && watchZones.length && zoneLayer) map.fitBounds(zoneLayer.getBounds(), { padding: [24, 24] });
    var area = 0, checked = 0, real = 0;
    shown.forEach(function (f) { area += Number(f.properties.area_m2) || 0; });
    set.forEach(function (f) { var v = verdictOf(idOf(f.properties)); if (v) { checked++; if (v === 'real') real++; } });
    $('sShown').textContent = num(shown.length);
    $('sArea').textContent = num(area);
    $('sChecked').textContent = checked + ' / ' + set.length;
    $('sAcc').textContent = checked ? Math.round(real / checked * 100) + '%' : '–';
    if (reopen && layerById[reopen]) layerById[reopen].openPopup();
  }
  function renderHistBars() {
    var box = $('histBox');
    if (view !== 'history' || !pastAlerts.length) { box.hidden = true; return; }
    var counts = {};
    yearsCompared.forEach(function (y) { counts[y] = 0; });
    filtered(true).forEach(function (f) { var y = f.properties.year; if (y) counts[y] = (counts[y] || 0) + 1; });
    var years = Object.keys(counts).sort();
    var max = Math.max.apply(null, years.map(function (y) { return counts[y]; }).concat([1]));
    $('histBars').innerHTML = years.length ? years.map(function (y) {
      return '<div class="hist-row"><span>' + esc(y) + '</span><span class="hist-track"><i style="width:' +
        (counts[y] ? Math.max(2, Math.round(counts[y] / max * 100)) : 0) + '%"></i></span><span>' + num(counts[y]) + '</span></div>';
    }).join('') : '<p class="muted small">' + esc(t('list.noMatch')) + '</p>';
    box.hidden = false;
  }
  function setYearCompare(y) {
    // closest yearly mosaic before the change, and the mosaic of the year itself (or today's imagery)
    var before = EOX_YEARS.filter(function (x) { return x <= y - 1; });
    leftSel.value = 'eox-' + (before.length ? before[before.length - 1] : EOX_YEARS[0]);
    rightSel.value = EOX_YEARS.indexOf(y) >= 0 ? 'eox-' + y : 'esri';
  }
  function focusAlert(id) {
    var layer = layerById[id];
    if (!layer) return;
    map.fitBounds(layer.getBounds(), { maxZoom: 16, padding: [40, 40] });
    layer.openPopup();
    if (window.innerWidth <= 860) $('map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!b || !map) return;
    var id = b.getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'compare') {
      var cf = findById(id), zp = cf ? zonePair(cf.properties) : null;
      if (cf && Number(cf.properties.year)) setYearCompare(Number(cf.properties.year));
      else if (zp) { leftSel.value = 'ov-' + zp.Before.i; rightSel.value = 'ov-' + zp.After.i; }
      toggle.checked = true;
      cmpMode = reduceMotion() ? 'slide' : 'flicker';
      setCompareLayers();
      setCmpMode(cmpMode);
      if (layerById[id]) map.fitBounds(layerById[id].getBounds(), { maxZoom: 16, padding: [40, 40] });
      map.closePopup();
      return;
    }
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
    if (act === 'label' || act === 'real' || act === 'false' || act === 'clear') reloadLocalChecks();
    if (act === 'label') {
      if (!hasOwn(verdicts, id)) verdicts[id] = verdictOf(id) || 'real';   // a published check becomes this device's
      labels[id] = Number(b.getAttribute('data-v'));
      saveVerdicts();
      saveLabels();
      map.closePopup();
      renderAlerts(false);
      renderStats();
      return;
    }
    if (act !== 'real' && act !== 'false' && act !== 'clear') return;
    if (act === 'clear') {
      delete labels[id];
      if (pubVerdicts[id]) verdicts[id] = ''; else delete verdicts[id];   // '' hides the published check on this device
    } else {
      if (act === 'real' && !hasOwn(verdicts, id) && pubLabels[id] !== undefined) labels[id] = pubLabels[id];
      verdicts[id] = act;
      if (act === 'false') labels[id] = 3;
      else if (labels[id] === 3) delete labels[id];
    }
    saveVerdicts();
    saveLabels();
    map.closePopup();
    renderAlerts(false);
    renderStats();
    if (act === 'real') focusAlert(id);   // reopen so the team can pick the type
  });

  // Share an alert with a landowner or an inspector: the phone's share menu, or copy the text.
  function shareAlert(id, btn) {
    var f = findById(id);
    if (!f) return;
    var p = f.properties, lat = Number(p.lat).toFixed(5), lon = Number(p.lon).toFixed(5);
    var link = location.href.split('#')[0] + '#map/' + id;
    var text = t('share.text', {
      type: typeName(typeKey(p)), area: num(p.area_m2), zone: zoneName(p.zone) || 'Al Dhafra',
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

  ['fZone', 'fType', 'fStatus', 'fYear'].forEach(function (id) { $(id).addEventListener('change', function () { renderAlerts(true); }); });
  $('fView').addEventListener('change', function () {
    view = this.value === 'history' ? 'history' : 'latest';
    if (map) { map.closePopup(); fillFilters(); renderAlerts(true); }
  });
  $('fConf').addEventListener('input', function () { $('fConfVal').textContent = this.value; renderAlerts(false); });
  $('fileInput').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { try { setData(JSON.parse(reader.result)); } catch (err) { $('list').innerHTML = '<div class="empty">GeoJSON?</div>'; } };
    reader.readAsText(file);
  });
  function downloadFile(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  $('downloadCsv').addEventListener('click', function () {
    var rows = [['set', 'year', 'zone', 'ai_type', 'verdict', 'team_type', 'area_m2', 'confidence', 'lat', 'lon', 'before_period', 'after_period']];
    [['latest', features], ['past', pastAlerts]].forEach(function (pair) {
      pair[1].forEach(function (f) {
        var p = f.properties, id = idOf(p), k = labelOf(id);
        rows.push([pair[0], p.year || '', p.zone, typeKey(p), verdictOf(id) || 'not checked', k === undefined ? '' : CLASS_KEYS[k],
          p.area_m2, p.confidence, p.lat, p.lon, p.before_period, p.after_period]);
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
    if (!repMap) {
      repMap = L.map('repMap', { maxZoom: MAX_ZOOM }).setView([23.4, 53.75], 8);
      L.tileLayer(ESRI_URL, { maxZoom: MAX_ZOOM, maxNativeZoom: MAX_ZOOM, attribution: ESRI_ATTR }).addTo(repMap);
      repMap.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng, false); });
    }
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
    $('kindNone').hidden = !about;   // "No damage here" only makes sense about an alert
    if (!about) {
      var none = document.querySelector('input[name=kind][value=none]');
      if (none) none.checked = false;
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
    if (pin) pin.setLatLng(pinLatLng);
    else pin = L.circleMarker(pinLatLng, { radius: 10, color: '#c62828', weight: 3, fillColor: '#e53935', fillOpacity: 0.6 }).addTo(repMap);
    if (zoom) repMap.setView(pinLatLng, 14);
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
    $('repDate').value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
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
    $('repNote').textContent = digits ? t('rep.photoNote') : (CONFIG.REPORT_FORM_URL ? '' : t('rep.noChannel'));
    $('repForm').hidden = true;
    $('repReady').hidden = false;
    $('repReady').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  $('againBtn').addEventListener('click', function () {
    $('repForm').reset();
    setAbout(null);
    pinLatLng = null;
    if (pin) { repMap.removeLayer(pin); pin = null; }
    renderPinInfo();
    $('repReady').hidden = true;
    $('repForm').hidden = false;
    var d = new Date();
    $('repDate').value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  });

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
  function renderInstall() {
    var standalone = isStandalone(), done = standalone || justInstalled;
    $('installBtn').hidden = done;
    $('installedNote').hidden = !done;
    $('installedNote').textContent = done ? '✓ ' + t(standalone ? 'al.installedHere' : 'al.installedDone') : '';
    if (done) $('installHow').hidden = true;
    // install steps for this device first, the others under "Using a different device?"
    var kind = deviceKind();
    var others = ['ios', 'android', 'desktop'].filter(function (k) { return k !== kind; });
    $('installHowMain').textContent = t('al.how.' + kind);
    $('installHowOther').innerHTML = others.map(function (k) { return '<li>' + esc(t('al.how.' + k)) + '</li>'; }).join('');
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
    try { return JSON.parse(localStorage.getItem(AREA_KEY) || '[]'); } catch (e) { return []; }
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
    if (!OS) { st.textContent = ''; return; }
    if (on && saved.length) {
      st.textContent = '✓ ' + t('al.statusOn', { z: areaNames(saved) });
      st.classList.add('ok-text');
    } else {
      st.textContent = t('al.statusOff');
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
    if (!OS) { err.textContent = t('al.unsupported'); return; }
    if (!OS.Notifications.isPushSupported()) { err.textContent = t('al.unsupported'); return; }
    if (window.Notification && Notification.permission === 'denied') { err.textContent = t('al.denied'); return; }
    Promise.resolve(OS.User.PushSubscription.optIn()).then(function () {
      if (window.Notification && Notification.permission === 'denied') { err.textContent = t('al.denied'); return; }
      sendTags(list);
      renderPush();
    }, function () { err.textContent = t('al.denied'); });
  });
  $('pushOff').addEventListener('click', function () {
    if (OS) Promise.resolve(OS.User.PushSubscription.optOut()).then(renderPush, renderPush);
  });

  // The website folder (works for user.github.io/desert-sentinel/ and for a root site).
  var BASE = location.pathname.replace(/[^/]*$/, '');
  if (CONFIG.ONESIGNAL_APP_ID) {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(function (OneSignal) {
      return OneSignal.init({
        appId: CONFIG.ONESIGNAL_APP_ID,
        serviceWorkerPath: BASE.replace(/^\//, '') + 'OneSignalSDK' + 'Worker.js',
        serviceWorkerParam: { scope: BASE }
      }).then(function () {
        OS = OneSignal;
        OS.User.PushSubscription.addEventListener('change', renderPush);
        renderPush();
      });
    });
    var sdk = document.createElement('script');
    sdk.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    sdk.defer = true;
    document.head.appendChild(sdk);
  } else if ('serviceWorker' in navigator) {
    // No notifications yet, but still register the worker so the app can be installed and opens offline.
    navigator.serviceWorker.register('OneSignalSDKWorker.js', { scope: BASE }).catch(function () {});
  }

  // ---------------- start ----------------
  initGlobe();
  applyLang();
  route();
  fetch('pipeline/config.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setZones);
  fetch('data/checks.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setChecks);
  fetch('data/history.geojson')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setHistory);
  fetch('data/alerts.geojson')
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(setData);
})();

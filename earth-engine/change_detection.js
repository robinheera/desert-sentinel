// =====================================================================
// Desert Sentinel - satellite change detection for Al Dhafra
// Tatweer Hackathon Edition 2, Track 1 (Environment)
//
// HOW TO USE
// 1. Open https://code.earthengine.google.com (free for non-commercial use).
// 2. Paste this whole file into a new script and press Run.
// 3. Check the map layers on the right. Adjust the zones and thresholds below.
// 4. Optional: draw training points (see section 6) to turn on the classifier.
//    You can also label alerts on the website's map and use its training file.
// 5. Go to the Tasks tab and run the export. Download alerts.geojson from
//    Google Drive and put it in the website's /data folder.
// =====================================================================


// ---------------------------------------------------------------------
// 1. WATCH ZONES
// Rough boxes [west, south, east, north] in degrees. Move or resize them
// to the exact places you want to watch. Keep zones small (a few km)
// so the script runs fast.
// ---------------------------------------------------------------------
var zones = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Rectangle([53.62, 23.62, 53.78, 23.72]),
             {zone: 'Madinat Zayed outskirts'}),
  ee.Feature(ee.Geometry.Rectangle([53.70, 23.05, 53.90, 23.17]),
             {zone: 'Liwa edge'})
  // Add more zones like this, for example an area with Al Barqa formations:
  // , ee.Feature(ee.Geometry.Rectangle([WEST, SOUTH, EAST, NORTH]), {zone: 'Al Barqa area'})
]);

// Places inside the zones that are NOT watched: the towns and the farm belt, where the ground
// changes for normal reasons (new houses, farm work). Points are [longitude, latitude].
// The same list is in pipeline/config.json (skip_areas): the website shows these areas in grey
// and leaves them out of the km² watched, and the automatic pipeline skips them too.
var skipAreas = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Polygon([[[53.6795, 23.62], [53.6795, 23.651], [53.6828, 23.652], [53.6828, 23.673], [53.6798, 23.704], [53.685, 23.7055], [53.69, 23.6915], [53.69, 23.708], [53.7015, 23.708], [53.7015, 23.6915], [53.7105, 23.6915], [53.714, 23.6865], [53.7165, 23.6775], [53.726, 23.6795], [53.7545, 23.6745], [53.755, 23.652], [53.742, 23.651], [53.742, 23.62]]]),
             {name: 'Madinat Zayed town'}),
  ee.Feature(ee.Geometry.Polygon([[[53.62, 23.6675], [53.636, 23.6675], [53.654, 23.669], [53.674, 23.669], [53.6795, 23.663], [53.6795, 23.6425], [53.653, 23.6425], [53.6375, 23.64], [53.6375, 23.62], [53.62, 23.62]]]),
             {name: 'Madinat Zayed west housing and farms'}),
  ee.Feature(ee.Geometry.Polygon([[[53.7, 23.17], [53.9, 23.17], [53.9, 23.10569], [53.8825, 23.10569], [53.87062, 23.10632], [53.86125, 23.11318], [53.835, 23.10881], [53.825, 23.10757], [53.82, 23.09508], [53.7825, 23.09508], [53.78, 23.10507], [53.765, 23.10507], [53.74125, 23.10007], [53.7, 23.09882]]]),
             {name: 'Liwa farm belt'}),
  ee.Feature(ee.Geometry.Polygon([[[53.75125, 23.09508], [53.77375, 23.09508], [53.77375, 23.08259], [53.75125, 23.08259]]]),
             {name: 'Liwa desert camp'})
]);


// ---------------------------------------------------------------------
// 2. SETTINGS
// ---------------------------------------------------------------------
// The same months one year apart, so the sun and the season match and only real changes show.
var BEFORE_START = '2025-09-01';
var BEFORE_END   = '2025-11-30';
var AFTER_START  = '2026-09-01';
var AFTER_END    = '2026-11-30';

var MAX_CLOUD_PERCENT = 10;    // skip images cloudier than this
var BRIGHT_CHANGE     = 0.08;  // change in average visible reflectance (0 to 1)
var BSI_CHANGE        = 0.08;  // change in Bare Soil Index (-1 to 1)
var MIN_PIXELS        = 8;     // smallest patch kept (1 pixel = 10 m x 10 m = 100 m2)
var NDVI_MAX          = 0.2;   // greener than this in either image = plants (farms, trees): skipped
var BUILT_MIN         = 0.5;   // Dynamic World built-up chance this high in either period = buildings: skipped
var SKIP_EDGE_M       = 20;    // also skip this many metres around farms, trees and buildings

var CRS   = 'EPSG:32639';      // UTM zone 39N, covers Madinat Zayed and Liwa
var SCALE = 10;                // metres per pixel
var BANDS = ['B2', 'B3', 'B4', 'B8', 'B11'];

var CLASS_NAMES = ['dump', 'digging', 'tracks', 'natural sand'];


// ---------------------------------------------------------------------
// 3. CLEAN COMPOSITE IMAGES (before and after)
// ---------------------------------------------------------------------
function composite(start, end) {
  return ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterBounds(zones)
    .filterDate(start, end)
    .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', MAX_CLOUD_PERCENT))
    .select(BANDS)
    .map(function (img) { return img.divide(10000); })   // to reflectance 0..1
    .median()
    .clip(zones);
}

function addIndices(img) {
  var bright = img.select(['B2', 'B3', 'B4']).reduce(ee.Reducer.mean()).rename('BRIGHT');
  var bsi = img.expression(
    '((SWIR + RED) - (NIR + BLUE)) / ((SWIR + RED) + (NIR + BLUE))', {
      SWIR: img.select('B11'), RED: img.select('B4'),
      NIR: img.select('B8'), BLUE: img.select('B2')
    }).rename('BSI');
  return img.addBands(bright).addBands(bsi);
}

var before = addIndices(composite(BEFORE_START, BEFORE_END));
var after  = addIndices(composite(AFTER_START, AFTER_END));


// ---------------------------------------------------------------------
// 4. CHANGE DETECTION
// ---------------------------------------------------------------------
var dBright = after.select('BRIGHT').subtract(before.select('BRIGHT')).rename('dBRIGHT');
var dBsi    = after.select('BSI').subtract(before.select('BSI')).rename('dBSI');
var change  = dBright.addBands(dBsi);

// Skip farms, trees, buildings and water: they change for normal reasons (crops, new houses)
// and would only give false alarms. Plants come from the two images themselves (NDVI);
// farms, towns and water come from the ESA WorldCover 2021 land cover map (10 m);
// buildings, including houses built since 2021, come from Dynamic World (made from the same
// Sentinel-2 images, every few days).
var plants = before.normalizedDifference(['B8', 'B4']).gt(NDVI_MAX)
  .or(after.normalizedDifference(['B8', 'B4']).gt(NDVI_MAX));
var landCover = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map');
var notDesert = landCover.remap([20, 30, 60], [0, 0, 0], 1);   // keep shrubland, grassland, bare ground
function builtChance(start, end) {
  var col = ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
    .filterBounds(zones).filterDate(start, end).select('built');
  return ee.Image(ee.Algorithms.If(col.size().gt(0), col.mean(), ee.Image.constant(0).rename('built'))).unmask(0);
}
var buildings = builtChance(BEFORE_START, BEFORE_END).max(builtChance(AFTER_START, AFTER_END)).gte(BUILT_MIN);
var inSkipArea = ee.Image(0).paint(skipAreas, 1);                 // the towns and farm belt listed above
var skip = plants.or(notDesert).or(buildings).or(inSkipArea)
  .reproject({crs: CRS, scale: SCALE})
  .focalMax({radius: SKIP_EDGE_M, units: 'meters'});

var changed = dBright.abs().gt(BRIGHT_CHANGE)
  .or(dBsi.abs().gt(BSI_CHANGE))
  .and(skip.not())
  .selfMask()
  .reproject({crs: CRS, scale: SCALE});

// keep only patches of at least MIN_PIXELS connected pixels
var patchSize  = changed.connectedPixelCount(256, true);
var candidates = changed.updateMask(patchSize.gte(MIN_PIXELS)).toInt();


// ---------------------------------------------------------------------
// 5. TURN PATCHES INTO ALERT POLYGONS
// ---------------------------------------------------------------------
var alerts = candidates.reduceToVectors({
  geometry: zones.geometry(),
  crs: CRS,
  scale: SCALE,
  geometryType: 'polygon',
  eightConnected: true,
  labelProperty: 'flag',
  maxPixels: 1e9,
  bestEffort: true
});

alerts = alerts.map(function (f) {
  var geom  = f.geometry();
  var stats = change.reduceRegion({
    reducer: ee.Reducer.mean(), geometry: geom, scale: SCALE, maxPixels: 1e8
  });
  var dB = ee.Number(ee.Algorithms.If(stats.get('dBRIGHT'), stats.get('dBRIGHT'), 0));
  var dS = ee.Number(ee.Algorithms.If(stats.get('dBSI'), stats.get('dBSI'), 0));
  // simple confidence: bigger change = more confident, capped at 1
  var confidence = dB.abs().add(dS.abs()).divide(0.4).min(1);
  var centroid = geom.centroid(1).transform('EPSG:4326', 1).coordinates();
  var zoneName = ee.Feature(zones.filterBounds(geom).first()).get('zone');
  return f.set({
    zone: zoneName,
    area_m2: geom.area(1).round(),
    d_brightness: dB,
    d_bare_soil: dS,
    confidence: confidence,
    lon: centroid.get(0),
    lat: centroid.get(1),
    before_period: BEFORE_START + ' to ' + BEFORE_END,
    after_period: AFTER_START + ' to ' + AFTER_END,
    class_name: 'unclassified'
  });
});


// ---------------------------------------------------------------------
// 6. OPTIONAL CLASSIFIER (random forest)
// In the Code Editor, use the point tool to create FOUR geometry imports
// named exactly: dump, digging, tracks, sand
// Set each import to "FeatureCollection" and add a property "class":
//   dump = 0, digging = 1, tracks = 2, sand = 3
// Use Google Earth's sharper historical images to decide what each point is.
// Aim for 25 or more points per class. Then press Run again.
// ---------------------------------------------------------------------
var stack = after.select(BANDS).addBands(change);

if (typeof dump !== 'undefined' && typeof digging !== 'undefined' &&
    typeof tracks !== 'undefined' && typeof sand !== 'undefined') {

  var training = dump.merge(digging).merge(tracks).merge(sand);
  var samples = stack.sampleRegions({
    collection: training, properties: ['class'], scale: SCALE
  });
  var classifier = ee.Classifier.smileRandomForest(50).train({
    features: samples, classProperty: 'class', inputProperties: stack.bandNames()
  });
  var classified = stack.classify(classifier).rename('class');

  alerts = alerts.map(function (f) {
    var mode = classified.reduceRegion({
      reducer: ee.Reducer.mode(), geometry: f.geometry(), scale: SCALE, maxPixels: 1e8
    }).get('class');
    // Earth Engine treats 0 as false, and 0 is "dump", so test for a missing value explicitly.
    var idx = ee.Number(ee.Algorithms.If(ee.Algorithms.IsEqual(mode, null), 3, mode)).round().int();
    return f.set('class_name', ee.List(CLASS_NAMES).get(idx));
  });

  // drop patches that are just natural sand movement
  alerts = alerts.filter(ee.Filter.neq('class_name', 'natural sand'));

  Map.addLayer(classified.updateMask(candidates),
    {min: 0, max: 3, palette: ['d62728', 'ff7f0e', '9467bd', 'bbbbbb']},
    'Classified changes');
  print('Classifier trained on', samples.size(), 'samples');

  // Save your labelled points so the automatic pipeline can reuse them.
  // Run this export from the Tasks tab, then save it as data/training.geojson.
  // The dates are saved with each point so the pipeline measures it in the right images.
  var trainingWithDates = training.map(function (f) {
    return f.set({
      before_period: BEFORE_START + ' to ' + BEFORE_END,
      after_period: AFTER_START + ' to ' + AFTER_END
    });
  });
  Export.table.toDrive({
    collection: trainingWithDates.select(['class', 'before_period', 'after_period']),
    description: 'training',
    folder: 'desert_sentinel',
    fileFormat: 'GeoJSON'
  });
} else {
  print('Classifier off: draw dump, digging, tracks and sand points to turn it on.');
}


// ---------------------------------------------------------------------
// 7. MAP LAYERS
// ---------------------------------------------------------------------
var rgb = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.35};
Map.centerObject(zones, 11);
Map.addLayer(before, rgb, 'Before (' + BEFORE_START.slice(0, 4) + ')', false);
Map.addLayer(after, rgb, 'After (' + AFTER_START.slice(0, 4) + ')');
Map.addLayer(skip.selfMask().clip(zones), {palette: ['00c853'], opacity: 0.35}, 'Skipped: farms, trees, town', false);
Map.addLayer(skipAreas.style({color: 'ffffff', fillColor: '00000040', width: 1}), {}, 'Skip areas (not watched)');
Map.addLayer(candidates, {palette: ['ff0000']}, 'Changed patches');
Map.addLayer(alerts.style({color: 'ffff00', fillColor: '00000000', width: 2}), {}, 'Alerts');
Map.addLayer(zones.style({color: '00ffff', fillColor: '00000000'}), {}, 'Watch zones');

print('Number of alerts', alerts.size());
print('First 10 alerts', alerts.limit(10));


// ---------------------------------------------------------------------
// 8. EXPORT (run it from the Tasks tab)
// ---------------------------------------------------------------------
Export.table.toDrive({
  collection: alerts,
  description: 'alerts',
  folder: 'desert_sentinel',
  fileFormat: 'GeoJSON'
});
// After the export finishes, download alerts.geojson from Google Drive
// and put it in the website's /data folder.


// ---------------------------------------------------------------------
// 9. OPTIONAL: BEFORE/AFTER IMAGES FOR THE WEBSITE'S COMPARE SLIDER
// This prints two image links per zone in the Console. Open each link,
// save the PNG into the website's /data folder with the file name shown,
// then copy the printed overlays.json text into data/overlays.json.
// The links expire after a while, so save the images straight away.
// ---------------------------------------------------------------------
zones.evaluate(function (fc) {
  var overlays = [];
  fc.features.forEach(function (f, i) {
    var name = f.properties.zone;
    var slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    var geom = ee.Geometry(f.geometry);
    var ring = f.geometry.coordinates[0];
    var lons = ring.map(function (c) { return c[0]; });
    var lats = ring.map(function (c) { return c[1]; });
    var bounds = [[Math.min.apply(null, lats), Math.min.apply(null, lons)],
                  [Math.max.apply(null, lats), Math.max.apply(null, lons)]];
    var thumb = {region: geom, dimensions: 1600, format: 'png'};
    print(name + ': save as ' + slug + '-before.png',
          before.visualize(rgb).getThumbURL(thumb));
    print(name + ': save as ' + slug + '-after.png',
          after.visualize(rgb).getThumbURL(thumb));
    overlays.push({label: name + ' before (' + BEFORE_START.slice(0, 7) + ')',
                   file: slug + '-before.png', bounds: bounds});
    overlays.push({label: name + ' after (' + AFTER_START.slice(0, 7) + ')',
                   file: slug + '-after.png', bounds: bounds});
  });
  print('Copy this into data/overlays.json:', JSON.stringify(overlays, null, 2));
});

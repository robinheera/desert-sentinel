"""Desert Sentinel - automatic detection pipeline.

One command does the whole job:
  1. downloads nothing: Google Earth Engine does the image work in the cloud
  2. compares the last few weeks of Sentinel-2 images with the same weeks last year
  3. finds patches where the ground changed sharply (dumping, digging, tracks),
     leaving out farms, buildings and the skip areas (towns and farm belt)
  4. sorts them with the AI classifier trained on your labelled alerts
  5. adds new alerts to data/alerts.geojson (the website reads this file)
  6. gives every alert in that file its type from the AI, so the map shows it
  7. sends a free app notification for each area with new alerts (on GitHub this happens
     later, once the website shows them: see .github/workflows/weekly-check.yml)

Setup (one time, on a team member's laptop):
  pip install earthengine-api
  earthengine authenticate
  Put your Google Cloud project ID in pipeline/config.json
  (the project must be registered for Earth Engine, non-commercial use is free)

Or let GitHub run it every week (.github/workflows/weekly-check.yml): it signs in with a
service account key kept as the secret EE_SERVICE_ACCOUNT_KEY (see the README).

Optional, for the AI classifier:
  Save labelled examples as data/training.geojson. Two ways to make it:
  - the website's alert map: mark alerts Real (and their type) or False alarm,
    then press "Download AI training file"
  - section 6 of earth-engine/change_detection.js

Optional, for app notifications:
  set ONESIGNAL_APP_ID and ONESIGNAL_API_KEY (see notify/send_alerts.py)

Run:
  python pipeline/run_detection.py              # detect and alert
  python pipeline/run_detection.py --no-alerts  # detect only
"""

import collections
import datetime as dt
import importlib.util
import json
import math
import os
import sys
from pathlib import Path

try:
    import ee
except ImportError:
    sys.exit("Install the Earth Engine API first: pip install earthengine-api")

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "pipeline" / "config.json").read_text(encoding="utf-8"))
ALERTS_FILE = ROOT / "data" / "alerts.geojson"
TRAINING_FILE = ROOT / "data" / "training.geojson"

BANDS = ["B2", "B3", "B4", "B8", "B11"]
CLASS_NAMES = ["dump", "digging", "tracks", "natural sand"]
INPUT_BANDS = BANDS + ["dBRIGHT", "dBSI"]
# The AI learns from at most this many pixels of each labelled alert, so one big alert
# can't outweigh many small ones (the smallest alerts have about 8 pixels).
PIXELS_PER_LABEL = int(CONFIG.get("train_pixels_per_alert", 10))


def date_windows(today):
    after_end = today
    after_start = today - dt.timedelta(days=CONFIG["after_days"])
    if CONFIG.get("compare_with_last_year", False):
        # The same days one year earlier: the sun is at the same height, so dune shadows and
        # seasonal haze look the same in both images and don't show up as change.
        before_start = after_start - dt.timedelta(days=365)
        before_end = after_end - dt.timedelta(days=365)
    else:
        before_end = after_start - dt.timedelta(days=CONFIG["before_gap_days"])
        before_start = before_end - dt.timedelta(days=CONFIG["before_days"])
    return [d.isoformat() for d in (before_start, before_end, after_start, after_end)]


def make_zones():
    feats = [ee.Feature(ee.Geometry.Rectangle(z["bbox"]), {"zone": z["zone"]}) for z in CONFIG["zones"]]
    return ee.FeatureCollection(feats)


def composite(zones, start, end, required=True):
    """Median of the clear Sentinel-2 images between start and end (end date not included).
    Returns None when there are no clear images and required is False."""
    col = (ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
           .filterBounds(zones)
           .filterDate(start, end)
           .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", CONFIG["max_cloud_percent"])))
    n = col.size().getInfo()
    if n == 0:
        if required:
            sys.exit(f"No clear Sentinel-2 images between {start} and {end}. "
                     "Increase after_days/before_days or max_cloud_percent in config.json.")
        return None
    print(f"  {n} clear images between {start} and {end}")
    return (col.select(BANDS)
            .map(lambda img: img.divide(10000))
            .median()
            .clip(zones))


def add_indices(img):
    bright = img.select(["B2", "B3", "B4"]).reduce(ee.Reducer.mean()).rename("BRIGHT")
    bsi = img.expression(
        "((SWIR + RED) - (NIR + BLUE)) / ((SWIR + RED) + (NIR + BLUE))",
        {"SWIR": img.select("B11"), "RED": img.select("B4"),
         "NIR": img.select("B8"), "BLUE": img.select("B2")}).rename("BSI")
    return img.addBands(bright).addBands(bsi)


_STACKS = {}   # images already built in this run, so training and typing alerts reuse them


def build_stack(zones, period, required=True):
    """period = (before_start, before_end, after_start, after_end).
    Returns the after image, the change bands and the AI input stack, or None if images are missing."""
    key = (id(zones), tuple(period))
    if key not in _STACKS:
        built = _build_stack(zones, period, required)
        if built is None:
            return None
        _STACKS[key] = built
    return _STACKS[key]


def _build_stack(zones, period, required):
    b_start, b_end, a_start, a_end = period
    before = composite(zones, b_start, b_end, required)
    if before is None:
        return None
    after = composite(zones, a_start, a_end, required)
    if after is None:
        return None
    before, after = add_indices(before), add_indices(after)
    d_bright = after.select("BRIGHT").subtract(before.select("BRIGHT")).rename("dBRIGHT")
    d_bsi = after.select("BSI").subtract(before.select("BSI")).rename("dBSI")
    change = d_bright.addBands(d_bsi)
    return {"change": change, "d_bright": d_bright, "d_bsi": d_bsi, "desert": desert_only(zones, period, before, after),
            "stack": after.select(BANDS).addBands(change)}


def built_chance(zones, start, end):
    """Average chance that a pixel is buildings, from Dynamic World (0 where there is no data)."""
    col = (ee.ImageCollection("GOOGLE/DYNAMICWORLD/V1")
           .filterBounds(zones).filterDate(start, end).select("built"))
    return ee.Image(ee.Algorithms.If(col.size().gt(0), col.mean(),
                                     ee.Image.constant(0).rename("built"))).unmask(0)


def skip_area_image():
    """1 inside the skip areas from config.json (towns and farm belt, not watched), else 0."""
    feats = [ee.Feature(ee.Geometry.Polygon([a["polygon"]]), {"name": a.get("name", "")})
             for a in CONFIG.get("skip_areas", []) if len(a.get("polygon", [])) >= 3]
    if not feats:
        return ee.Image(0)
    return ee.Image(0).paint(ee.FeatureCollection(feats), 1)


def desert_only(zones, period, before, after):
    """1 where the ground is open desert: no plants in either image (farms, trees), not farmland,
    town or water on the ESA WorldCover 2021 map, no buildings on Dynamic World in either
    period (this catches houses built since 2021), and outside the skip areas in config.json,
    with a small edge around them. Those places change for normal reasons (crops, new houses)
    and would only give false alarms."""
    b_start, b_end, a_start, a_end = period
    ndvi_max = CONFIG.get("ndvi_max", 0.2)
    plants = (before.normalizedDifference(["B8", "B4"]).gt(ndvi_max)
              .Or(after.normalizedDifference(["B8", "B4"]).gt(ndvi_max)))
    cover = ee.ImageCollection("ESA/WorldCover/v200").first().select("Map")
    not_desert = cover.remap([20, 30, 60], [0, 0, 0], 1)   # keep shrubland, grassland, bare ground
    buildings = (built_chance(zones, b_start, b_end).max(built_chance(zones, a_start, a_end))
                 .gte(CONFIG.get("built_min", 0.5)))
    skip = (plants.Or(not_desert).Or(buildings).Or(skip_area_image())
            .reproject(crs=CONFIG["crs"], scale=CONFIG["scale"])
            .focalMax(radius=CONFIG.get("skip_edge_m", 20), units="meters"))
    return skip.Not()


def parse_period(text):
    """'2026-09-01 to 2026-11-30' -> ('2026-09-01', '2026-11-30'), otherwise None."""
    parts = [p.strip() for p in str(text or "").split(" to ")]
    if len(parts) != 2:
        return None
    try:
        dt.date.fromisoformat(parts[0])
        dt.date.fromisoformat(parts[1])
    except ValueError:
        return None
    return parts[0], parts[1]


def load_training():
    """Labelled examples from data/training.geojson as (geometry, class, period or None).
    The website's 'Download AI training file' button and section 6 of the Code Editor
    script both write this file. class: 0 dump, 1 digging, 2 tracks, 3 natural sand / not damage."""
    if not TRAINING_FILE.exists():
        return []
    data = json.loads(TRAINING_FILE.read_text(encoding="utf-8"))
    rows = []
    for f in data.get("features", []):
        props = f.get("properties") or {}
        geom = f.get("geometry")
        try:
            cls = int(props.get("class"))
        except (TypeError, ValueError):
            continue
        if not geom or not 0 <= cls < len(CLASS_NAMES):
            continue
        before, after = parse_period(props.get("before_period")), parse_period(props.get("after_period"))
        period = before + after if before and after else None
        rows.append((geom, cls, period))
    return rows


def labelled_pixels(stack, geom, cls, seed):
    """At most PIXELS_PER_LABEL pixels of one labelled alert, picked at random, each marked with its class."""
    fc = ee.FeatureCollection([ee.Feature(ee.Geometry(geom), {"class": cls})])
    pixels = stack.sampleRegions(collection=fc, properties=["class"], scale=CONFIG["scale"])
    return pixels.randomColumn("pick", seed).limit(PIXELS_PER_LABEL, "pick")


def merge_all(parts):
    """Merge many FeatureCollections in pairs, so the Earth Engine request stays shallow."""
    while len(parts) > 1:
        parts = [parts[i].merge(parts[i + 1]) if i + 1 < len(parts) else parts[i]
                 for i in range(0, len(parts), 2)]
    return parts[0]


def train_classifier(zones, default_period):
    """Train the random forest. Each labelled example is measured in the images of the
    period it was labelled in, so old labels stay correct, and gives at most PIXELS_PER_LABEL
    pixels, so every alert counts about the same. Returns None if there is too little."""
    rows = load_training()
    if not rows:
        print("No data/training.geojson yet, so alerts stay unclassified.")
        return None
    groups = {}
    for geom, cls, period in rows:
        groups.setdefault(period or tuple(default_period), []).append((geom, cls))

    samples = []
    for period, items in groups.items():
        built = build_stack(zones, period, required=False)
        if built is None:
            print(f"  Skipped {len(items)} labelled example(s): no clear images for "
                  f"{period[0]} to {period[1]} or {period[2]} to {period[3]}.")
            continue
        for geom, cls in items:
            samples.append(labelled_pixels(built["stack"], geom, cls, seed=len(samples) + 1))
    if not samples:
        print("No usable labelled examples, so alerts stay unclassified.")
        return None

    merged = merge_all(samples)
    counts = merged.aggregate_histogram("class").getInfo() or {}
    print(f"  Training pixels per class ({len(samples)} labelled alerts, at most {PIXELS_PER_LABEL} pixels each):",
          ", ".join(f"{CLASS_NAMES[int(float(k))]}: {v}" for k, v in sorted(counts.items(), key=lambda kv: float(kv[0]))))
    if len(counts) < 2:
        print("Label at least two different types to train the AI. Alerts stay unclassified for now.")
        return None
    return ee.Classifier.smileRandomForest(50).train(
        features=merged, classProperty="class", inputProperties=INPUT_BANDS)


def detect_between(zones, period, classifier=None, required=True):
    """Find change patches between the before and after windows of period.
    Returns a list of GeoJSON features, or None if images are missing and required is False."""
    crs, scale = CONFIG["crs"], CONFIG["scale"]
    b_start, b_end, a_start, a_end = period
    built = build_stack(zones, period, required)
    if built is None:
        return None
    change, d_bright, d_bsi = built["change"], built["d_bright"], built["d_bsi"]

    changed = (d_bright.abs().gt(CONFIG["bright_change"])
               .Or(d_bsi.abs().gt(CONFIG["bsi_change"]))
               .And(built["desert"])
               .selfMask()
               .reproject(crs=crs, scale=scale))
    patch_size = changed.connectedPixelCount(256, True)
    candidates = changed.updateMask(patch_size.gte(CONFIG["min_pixels"])).toInt()

    alerts = candidates.reduceToVectors(
        geometry=zones.geometry(), crs=crs, scale=scale, geometryType="polygon",
        eightConnected=True, labelProperty="flag", maxPixels=1e9, bestEffort=True)

    def describe(f):
        geom = f.geometry()
        stats = change.reduceRegion(reducer=ee.Reducer.mean(), geometry=geom, scale=scale, maxPixels=1e8)
        db = ee.Number(ee.Algorithms.If(stats.get("dBRIGHT"), stats.get("dBRIGHT"), 0))
        ds = ee.Number(ee.Algorithms.If(stats.get("dBSI"), stats.get("dBSI"), 0))
        centroid = geom.centroid(1).transform("EPSG:4326", 1).coordinates()
        return (ee.Feature(geom.transform("EPSG:4326", 1))
                .set({
                    "zone": ee.Feature(zones.filterBounds(geom).first()).get("zone"),
                    "area_m2": geom.area(1).round(),
                    "d_brightness": db,
                    "d_bare_soil": ds,
                    "confidence": db.abs().add(ds.abs()).divide(0.4).min(1),
                    "lon": centroid.get(0),
                    "lat": centroid.get(1),
                    "before_period": f"{b_start} to {b_end}",
                    "after_period": f"{a_start} to {a_end}",
                    "class_name": "unclassified",
                }))

    alerts = alerts.map(describe)

    if classifier is not None:
        classified = built["stack"].classify(classifier).rename("class")

        def classify(f):
            mode = classified.reduceRegion(
                reducer=ee.Reducer.mode(), geometry=f.geometry(), scale=scale, maxPixels=1e8).get("class")
            # Earth Engine treats 0 as false, and 0 is "dump", so test for a missing value explicitly.
            idx = ee.Number(ee.Algorithms.If(ee.Algorithms.IsEqual(mode, None), 3, mode)).round().int()
            return f.set("class_name", ee.List(CLASS_NAMES).get(idx))

        alerts = alerts.map(classify).filter(ee.Filter.neq("class_name", "natural sand"))

    print("Running the analysis in Earth Engine (this can take a minute)...")
    return alerts.getInfo().get("features", [])


def detect(today):
    zones = make_zones()
    period = date_windows(today)
    print("Building before and after images...")
    classifier = train_classifier(zones, period)
    return detect_between(zones, period, classifier, required=True)


def init_earth_engine():
    project = CONFIG.get("earth_engine_project", "")
    if not project or project.startswith("PUT-"):
        sys.exit("Put your Google Cloud project ID in pipeline/config.json first.")
    key = os.environ.get("EE_SERVICE_ACCOUNT_KEY", "").strip()
    if key:
        # the weekly run on GitHub: a service account's JSON key, kept as a secret (never in the repository)
        try:
            email = json.loads(key)["client_email"]
        except (ValueError, KeyError, TypeError):
            sys.exit("EE_SERVICE_ACCOUNT_KEY must be the whole JSON key file of a service account.")
        ee.Initialize(ee.ServiceAccountCredentials(email, key_data=key), project=project)
        print(f"Signed in to Earth Engine as {email}.")
    else:
        # on a laptop: the account signed in with "earthengine authenticate"
        ee.Initialize(project=project)


def alert_key(props):
    return f"{float(props['lat']):.4f},{float(props['lon']):.4f}"


SAME_PLACE_M = 20   # a patch this close to an earlier alert is the same place seen again


def same_place(p, q):
    """True if two alerts' centres are within SAME_PLACE_M metres. Each run's images differ
    a little, so the same patch can come back with its centre moved by a few metres."""
    dy = (float(p["lat"]) - float(q["lat"])) * 110574
    dx = (float(p["lon"]) - float(q["lon"])) * 111320 * math.cos(math.radians(float(p["lat"])))
    return dx * dx + dy * dy <= SAME_PLACE_M * SAME_PLACE_M


def point_in_polygon(x, y, poly):
    """True if the point (lon x, lat y) is inside the polygon (a list of [lon, lat])."""
    inside = False
    for i in range(len(poly)):
        x1, y1 = poly[i][0], poly[i][1]
        x2, y2 = poly[(i + 1) % len(poly)][0], poly[(i + 1) % len(poly)][1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def in_skip_area(props):
    """True if an alert's centre is inside one of the skip areas in config.json."""
    try:
        x, y = float(props["lon"]), float(props["lat"])
    except (KeyError, TypeError, ValueError):
        return False
    return any(len(a.get("polygon", [])) >= 3 and point_in_polygon(x, y, a["polygon"])
               for a in CONFIG.get("skip_areas", []))


def merge(new_features, today):
    """Keep earlier alerts, add only new places, and mark when each was first seen.
    Earlier alerts inside the skip areas are removed, so the map matches the current settings."""
    existing = []
    if ALERTS_FILE.exists():
        existing = json.loads(ALERTS_FILE.read_text(encoding="utf-8")).get("features", [])
    kept = [f for f in existing if not in_skip_area(f.get("properties") or {})]
    if len(kept) < len(existing):
        print(f"  Removed {len(existing) - len(kept)} earlier alert(s) inside the skip areas (towns and farm belt).")
    existing = kept
    known = {alert_key(f["properties"]) for f in existing if "lat" in f.get("properties", {})}
    places = [f["properties"] for f in existing if "lat" in f.get("properties", {}) and "lon" in f["properties"]]

    added = []
    for f in new_features:
        props = f.get("properties", {})
        if "lat" not in props or "lon" not in props:
            continue
        key = alert_key(props)
        if key in known or in_skip_area(props) or any(same_place(props, q) for q in places):
            continue
        props["first_seen"] = today.isoformat()
        f.pop("id", None)
        added.append(f)
        known.add(key)
        places.append(props)

    ALERTS_FILE.parent.mkdir(exist_ok=True)
    # last_check tells the website when the desert was last checked, even when nothing new was found
    ALERTS_FILE.write_text(json.dumps({"type": "FeatureCollection", "last_check": today.isoformat(),
                                       "features": existing + added}, indent=1),
                           encoding="utf-8")
    return added


def classify_saved_alerts(zones, classifier):
    """Give every alert in data/alerts.geojson its type from the newly trained AI, so earlier
    alerts get one too. Each alert is measured in the images of its own before and after dates.
    Alerts the AI calls natural sand stay on the map with that type, so no checked alert disappears."""
    data = json.loads(ALERTS_FILE.read_text(encoding="utf-8"))
    feats = data.get("features", [])
    groups = {}
    for k, f in enumerate(feats):
        props = f.get("properties") or {}
        before, after = parse_period(props.get("before_period")), parse_period(props.get("after_period"))
        if f.get("geometry") and before and after:
            groups.setdefault(before + after, []).append(k)

    typed = 0
    for period, keys in groups.items():
        built = build_stack(zones, period, required=False)
        if built is None:
            print(f"  {len(keys)} alert(s) keep their old type: no clear images for "
                  f"{period[0]} to {period[1]} or {period[2]} to {period[3]}.")
            continue
        classified = built["stack"].classify(classifier).rename("class")

        def most_common_class(f):
            mode = classified.reduceRegion(reducer=ee.Reducer.mode(), geometry=f.geometry(),
                                           scale=CONFIG["scale"], maxPixels=1e8).get("class")
            return f.set("class", mode)

        fc = ee.FeatureCollection([ee.Feature(ee.Geometry(feats[k]["geometry"]), {"k": k}) for k in keys])
        for r in fc.map(most_common_class).getInfo().get("features", []):
            props = r.get("properties") or {}
            if props.get("k") is None or props.get("class") is None:
                continue
            feats[int(props["k"])]["properties"]["class_name"] = CLASS_NAMES[int(round(float(props["class"])))]
            typed += 1

    ALERTS_FILE.write_text(json.dumps(data, indent=1), encoding="utf-8")
    kinds = collections.Counter((f.get("properties") or {}).get("class_name") or "unclassified" for f in feats)
    print(f"AI types given to {typed} of the {len(feats)} alerts on the map: "
          + ", ".join(f"{k}: {v}" for k, v in sorted(kinds.items())))


def main():
    init_earth_engine()

    today = dt.date.today()
    zones = make_zones()
    period = date_windows(today)
    print("Building before and after images...")
    classifier = train_classifier(zones, period)
    features = detect_between(zones, period, classifier, required=True)
    added = merge(features, today)
    print(f"{len(features)} change patches found, {len(added)} new alert(s) added to {ALERTS_FILE}.")
    if added:
        kinds = collections.Counter(f["properties"].get("class_name") or "unclassified" for f in added)
        print("  New alerts by type: " + ", ".join(f"{k}: {v}" for k, v in sorted(kinds.items())))
    if classifier is not None:
        classify_saved_alerts(zones, classifier)

    if "--no-alerts" not in sys.argv and added:
        spec = importlib.util.spec_from_file_location("send_alerts", ROOT / "notify" / "send_alerts.py")
        notify = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(notify)
        notify.send_new_alerts(min_confidence=CONFIG["min_confidence_to_alert"])

    print("Done. Commit and push data/alerts.geojson to update the website.")


if __name__ == "__main__":
    main()

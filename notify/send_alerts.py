"""Desert Sentinel - send free app notifications for new alerts.

Reads data/alerts.geojson and sends one notification per new alert, only to
people who chose that area (or "All areas") on the website's Get alerts page.
Notifications are sent through OneSignal's free web push service, so they reach
phones and computers that installed the app. No SMS, no cost.

Setup (one time):
  1. Make a free account at https://onesignal.com and create a Web app.
     Site URL: your GitHub Pages address, e.g. https://<username>.github.io
  2. Copy the App ID into assets/app.js (CONFIG.ONESIGNAL_APP_ID).
  3. Copy the App API key (Settings > Keys & IDs) and set two environment variables:
       ONESIGNAL_APP_ID=<app id>
       ONESIGNAL_API_KEY=<app api key>      (never commit this key)
  4. Put your website address in pipeline/config.json ("website_url").

Run:
  python notify/send_alerts.py                 # send new alerts
  python notify/send_alerts.py --dry-run       # print what would be sent
  python notify/send_alerts.py --first-send    # first time only: send just the newest alert,
                                               # and mark the older ones as already sent
  python notify/send_alerts.py --resend        # send the newest alert again (for a recording or a
                                               # demo); it goes to everyone who chose that area

Uses only the Python standard library.
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALERTS_FILE = ROOT / "data" / "alerts.geojson"
SENT_FILE = ROOT / "notify" / "sent_alerts.json"
CONFIG_FILE = ROOT / "pipeline" / "config.json"
API_URL = "https://api.onesignal.com/notifications?c=push"
MIN_CONFIDENCE = 0.3  # skip weak alerts

TYPES = {
    "dump": ("Dumped waste", "مخلفات مرمية"),
    "digging": ("Digging or sand removal", "حفر أو نقل رمال"),
    "tracks": ("Vehicle damage", "أضرار من المركبات"),
    "unclassified": ("Ground change", "تغيّر في الأرض"),
}
ZONES_AR = {
    "Madinat Zayed outskirts": "أطراف مدينة زايد",
    "Liwa edge": "أطراف ليوا",
    "Al Barqa area": "منطقة البرقة",
}


def zone_tag(zone):
    """Same rule as zoneTag() in assets/app.js."""
    return "zone_" + re.sub(r"[^a-z0-9]+", "_", str(zone).lower()).strip("_")


def alert_id(props):
    return f"{float(props['lat']):.5f},{float(props['lon']):.5f}"


def website_url():
    try:
        url = json.loads(CONFIG_FILE.read_text(encoding="utf-8")).get("website_url", "")
    except (OSError, ValueError):
        url = ""
    return url if url.startswith("https://") and "YOUR-" not in url else ""


def build_notification(props, app_id, site):
    zone = props.get("zone") or "Al Dhafra"
    kind_en, kind_ar = TYPES.get(props.get("class_name") or "unclassified", TYPES["unclassified"])
    area = int(round(float(props.get("area_m2", 0))))
    conf = round(float(props.get("confidence", 0)) * 100)
    lat, lon = float(props["lat"]), float(props["lon"])
    body = {
        "app_id": app_id,
        "target_channel": "push",
        "headings": {"en": "Desert Sentinel: new alert", "ar": "حارس الصحراء: تنبيه جديد"},
        "contents": {
            "en": f"{kind_en}, about {area:,} m², {zone}. Change strength {conf}%. Tap to see it on the map.",
            "ar": f"{kind_ar}، حوالي {area:,} م²، {ZONES_AR.get(zone, zone)}. قوة التغيّر {conf}%. اضغط لرؤيته على الخريطة.",
        },
        # people who chose this area, or "All areas"
        "filters": [
            {"field": "tag", "key": zone_tag(zone), "relation": "=", "value": "1"},
            {"operator": "OR"},
            {"field": "tag", "key": "all", "relation": "=", "value": "1"},
        ],
        # opens the map at this alert (the website reads #map/<lat>,<lon>)
        "url": (site + "#map/" + alert_id(props)) if site else f"https://www.google.com/maps/@{lat},{lon},500m/data=!3m1!1e3",
    }
    return body


def send(api_key, body):
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": f"Key {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            result = json.load(resp)
    except urllib.error.HTTPError as e:
        print(f"OneSignal error {e.code}: {e.read().decode('utf-8', 'replace')[:300]}")
        return False
    except (OSError, ValueError) as e:
        # no connection or an odd reply: this alert is tried again next run, and the map is still saved
        print(f"OneSignal could not be reached: {e}")
        return False
    if not result.get("id"):
        # Accepted, but nobody has chosen this area yet.
        print(f"  no subscribers for this area yet ({result.get('errors')})")
    return True


def newest_first(feature):
    props = feature.get("properties", {})
    return (str(props.get("first_seen") or ""), float(props.get("confidence", 0)))


def send_new_alerts(dry_run=False, min_confidence=MIN_CONFIDENCE, first_send=False):
    """Notify about every alert in data/alerts.geojson that has not been sent yet.
    With first_send, only the newest unsent alert is sent, and every alert already in the
    file is marked as sent, so people who sign up later never get a pile of old alerts.
    Returns the number of alerts sent (or printed in dry-run mode)."""
    app_id = os.environ.get("ONESIGNAL_APP_ID", "")
    api_key = os.environ.get("ONESIGNAL_API_KEY", "")
    if not dry_run and not (app_id and api_key):
        print("Notifications not set up (ONESIGNAL_APP_ID, ONESIGNAL_API_KEY). Skipping.")
        return 0
    if not ALERTS_FILE.exists():
        print(f"No alerts file at {ALERTS_FILE}. Run the detection first.")
        return 0

    site = website_url()
    features = json.loads(ALERTS_FILE.read_text(encoding="utf-8")).get("features", [])
    sent = set(json.loads(SENT_FILE.read_text())) if SENT_FILE.exists() else set()

    if first_send:
        todo = [f for f in features if "lat" in f.get("properties", {}) and "lon" in f.get("properties", {})
                and float(f["properties"].get("confidence", 0)) >= min_confidence
                and alert_id(f["properties"]) not in sent]
        newest = max(todo, key=newest_first) if todo else None
        older = {alert_id(f["properties"]) for f in features
                 if "lat" in f.get("properties", {}) and "lon" in f.get("properties", {})} - sent
        if newest is not None:
            older.discard(alert_id(newest["properties"]))
        count = 0
        if newest is not None:
            body = build_notification(newest["properties"], app_id or "YOUR-APP-ID", site)
            if dry_run:
                print(json.dumps({k: body[k] for k in ("headings", "contents", "filters", "url")}, ensure_ascii=False, indent=2), "\n")
                count = 1
            elif send(api_key, body):
                sent.add(alert_id(newest["properties"]))
                count = 1
        if dry_run:
            print(f"{count} alert(s) would be sent. {len(older)} older alert(s) would be marked as already sent.")
            return count
        sent |= older
        SENT_FILE.write_text(json.dumps(sorted(sent), indent=2))
        print(f"{count} alert(s) sent. {len(older)} older alert(s) marked as already sent, so they are never sent later.")
        return count

    count = 0
    for feature in features:
        props = feature.get("properties", {})
        if "lat" not in props or "lon" not in props:
            continue
        if float(props.get("confidence", 0)) < min_confidence:
            continue
        aid = alert_id(props)
        if aid in sent:
            continue
        body = build_notification(props, app_id or "YOUR-APP-ID", site)
        if dry_run:
            print(json.dumps({k: body[k] for k in ("headings", "contents", "filters", "url")}, ensure_ascii=False, indent=2), "\n")
            count += 1
        elif send(api_key, body):
            sent.add(aid)
            count += 1

    if not dry_run:
        SENT_FILE.write_text(json.dumps(sorted(sent), indent=2))
    print(f"{count} new alert(s) {'printed' if dry_run else 'sent'}.")
    return count


def resend_newest(dry_run=False, min_confidence=MIN_CONFIDENCE):
    """Send the newest alert again, whether or not it was sent before. For screen recordings
    and live demos. It goes to everyone who chose that area or "All areas", so use it while
    only team phones are signed up, or tell your subscribers first. sent_alerts.json is not changed."""
    app_id = os.environ.get("ONESIGNAL_APP_ID", "")
    api_key = os.environ.get("ONESIGNAL_API_KEY", "")
    if not dry_run and not (app_id and api_key):
        print("Notifications not set up (ONESIGNAL_APP_ID, ONESIGNAL_API_KEY). Skipping.")
        return 0
    if not ALERTS_FILE.exists():
        print(f"No alerts file at {ALERTS_FILE}. Run the detection first.")
        return 0
    features = [f for f in json.loads(ALERTS_FILE.read_text(encoding="utf-8")).get("features", [])
                if "lat" in f.get("properties", {}) and "lon" in f.get("properties", {})
                and float(f["properties"].get("confidence", 0)) >= min_confidence]
    if not features:
        print("No alert to send.")
        return 0
    props = max(features, key=newest_first)["properties"]
    body = build_notification(props, app_id or "YOUR-APP-ID", website_url())
    where = f"{props.get('zone') or 'Al Dhafra'}, about {int(round(float(props.get('area_m2', 0)))):,} m2 ({alert_id(props)})"
    if dry_run:
        print(json.dumps({k: body[k] for k in ("headings", "contents", "filters", "url")}, ensure_ascii=False, indent=2), "\n")
        print(f"Would send again: {where}.")
        return 1
    if send(api_key, body):
        print(f"Sent again: {where}. It went to everyone who chose that area or All areas.")
        return 1
    return 0


def main():
    if "--resend" in sys.argv:
        resend_newest(dry_run="--dry-run" in sys.argv)
    else:
        send_new_alerts(dry_run="--dry-run" in sys.argv, first_send="--first-send" in sys.argv)


if __name__ == "__main__":
    main()

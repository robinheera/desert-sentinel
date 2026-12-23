"""Desert Sentinel - send free app notifications for new alerts.

Reads data/alerts.geojson and sends one notification per area with new alerts, only to
people who chose that area (or "All areas") on the website's Get alerts page. It says how
many new places there are and opens the map at the strongest one.
No message goes out for a change the AI thinks is only moving sand. And if far more new
places than usual turn up in one area at once (max_new_alerts_to_send in
pipeline/config.json), it is probably dust, rain or a bad image, so that area's message is
held back until the team has looked at the map (--held sends it).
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
  python notify/send_alerts.py --wait          # first wait until the website shows the new alerts
  python notify/send_alerts.py --held          # send what was held back, without the alerts the team
                                               # has marked as false alarms or probably permitted
  python notify/send_alerts.py --first-send    # first time only: send just the newest alert,
                                               # and mark the older ones as already sent
  python notify/send_alerts.py --resend        # send the newest alert again (for a recording or a
                                               # demo); it goes to everyone who chose that area

Uses only the Python standard library.
"""

import collections
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALERTS_FILE = ROOT / "data" / "alerts.geojson"
SENT_FILE = ROOT / "notify" / "sent_alerts.json"
HELD_FILE = ROOT / "notify" / "held_alerts.json"   # held back by the dust check, waiting for the team
CHECKS_FILE = ROOT / "data" / "checks.json"
CONFIG_FILE = ROOT / "pipeline" / "config.json"
API_URL = "https://api.onesignal.com/notifications?c=push"
MIN_CONFIDENCE = 0.3  # skip weak alerts
MAX_NEW = 15          # more new alerts than this in one area at once: hold its message back (the dust check)
MAX_AGE_DAYS = 14     # an alert that has been on the map for longer than this is not news any more
SAND = "natural sand" # what the AI calls moving sand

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


def setting(name, fallback):
    """A value from pipeline/config.json."""
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8")).get(name, fallback)
    except (OSError, ValueError):
        return fallback


def website_url():
    url = str(setting("website_url", ""))
    return url if url.startswith("https://") and "YOUR-" not in url else ""


def read_ids(path):
    return set(json.loads(path.read_text(encoding="utf-8"))) if path.exists() else set()


def write_ids(path, ids):
    path.write_text(json.dumps(sorted(ids), indent=2), encoding="utf-8")


def located(features):
    """The properties of every alert that has a place."""
    rows = [f.get("properties") or {} for f in features]
    return [p for p in rows if "lat" in p and "lon" in p]


def wait_for_site(minutes=12, every=15):
    """Wait until the website shows the alerts in data/alerts.geojson, so a message never arrives
    before its alert is on the map. Gives up after a while: the alert page then says it is on its way."""
    site = website_url()
    data = json.loads(ALERTS_FILE.read_text(encoding="utf-8"))
    want = {alert_id(p) for p in located(data.get("features", []))}
    if not site:
        return False
    end = time.time() + minutes * 60
    while True:
        try:
            req = urllib.request.Request(f"{site}data/alerts.geojson?now={int(time.time())}",
                                         headers={"Cache-Control": "no-cache", "User-Agent": "desert-sentinel"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                there = json.load(resp)
            if there.get("last_check") == data.get("last_check") and want <= {alert_id(p) for p in located(there.get("features", []))}:
                print("The website shows the new alerts.")
                return True
        except (OSError, ValueError):
            pass   # not published yet, or no connection for a moment
        if time.time() >= end:
            print(f"::warning::The website did not show the new alerts within {minutes} minutes. Sending the messages anyway.")
            return False
        time.sleep(every)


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


def places(n):
    """"3 new places", in English and Arabic."""
    ar = "مكانان جديدان" if n == 2 else f"{n} أماكن جديدة" if n <= 10 else f"{n} مكاناً جديداً"
    return f"{n} new places", ar


def build_area_notification(alerts, app_id, site):
    """One message for all the new alerts of one area. It opens the map at the strongest one."""
    top = max(alerts, key=lambda p: (float(p.get("confidence", 0)), float(p.get("area_m2", 0))))
    body = build_notification(top, app_id, site)
    if len(alerts) > 1:
        zone = top.get("zone") or "Al Dhafra"
        kind_en, kind_ar = TYPES.get(top.get("class_name") or "unclassified", TYPES["unclassified"])
        area = int(round(float(top.get("area_m2", 0))))
        en, ar = places(len(alerts))
        body["headings"] = {"en": f"Desert Sentinel: {en}", "ar": f"حارس الصحراء: {ar}"}
        body["contents"] = {
            "en": f"{zone}. The strongest change: {kind_en.lower()}, about {area:,} m². Tap to see it on the map.",
            "ar": f"{ZONES_AR.get(zone, zone)}. أقوى تغيّر: {kind_ar}، حوالي {area:,} م². اضغط لرؤيته على الخريطة.",
        }
    return body


def show(body):
    print(json.dumps({k: body[k] for k in ("headings", "contents", "filters", "url")}, ensure_ascii=False, indent=2), "\n")


def worth_sending(alerts):
    """Without the alerts the team has marked as a false alarm or as probably permitted (data/checks.json),
    and without unchecked ones the AI calls moving sand."""
    try:
        checks = json.loads(CHECKS_FILE.read_text(encoding="utf-8")).get("checks", {})
    except (OSError, ValueError):
        checks = {}

    def keep(p):
        check = checks.get(alert_id(p)) or {}
        if check.get("verdict"):
            return check["verdict"] == "real" and not check.get("permitted")
        return p.get("class_name") != SAND

    return [p for p in alerts if keep(p)]


def by_area(alerts):
    areas = {}
    for p in alerts:
        areas.setdefault(p.get("zone") or "Al Dhafra", []).append(p)
    return areas


def is_old(props, last_check):
    """True if an alert has been on the map for more than MAX_AGE_DAYS."""
    try:
        return (dt.date.fromisoformat(last_check) - dt.date.fromisoformat(props["first_seen"])).days > MAX_AGE_DAYS
    except (KeyError, TypeError, ValueError):
        return False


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


def send_new_alerts(dry_run=False, min_confidence=MIN_CONFIDENCE, first_send=False, wait=False):
    """Notify about the alerts in data/alerts.geojson that have not been sent yet: one message per area.
    An area with more than max_new_alerts_to_send new alerts from the last check is held back (the dust check).
    With first_send, only the newest unsent alert is sent, and every alert already in the
    file is marked as sent, so people who sign up later never get a pile of old alerts.
    With wait, the messages go out once the website shows the new alerts.
    Returns the number of messages sent (or printed in dry-run mode)."""
    app_id = os.environ.get("ONESIGNAL_APP_ID", "")
    api_key = os.environ.get("ONESIGNAL_API_KEY", "")
    if not dry_run and not (app_id and api_key):
        print("Notifications not set up (ONESIGNAL_APP_ID, ONESIGNAL_API_KEY). Skipping.")
        return 0
    if not ALERTS_FILE.exists():
        print(f"No alerts file at {ALERTS_FILE}. Run the detection first.")
        return 0

    site = website_url()
    data = json.loads(ALERTS_FILE.read_text(encoding="utf-8"))
    features = data.get("features", [])
    sent = read_ids(SENT_FILE)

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

    last_check = str(data.get("last_check") or "")
    held = read_ids(HELD_FILE)
    limit = int(setting("max_new_alerts_to_send", MAX_NEW))
    # everything the last check found counts for the dust check, also weak changes and moving sand
    found = collections.Counter(p.get("zone") or "Al Dhafra" for p in located(features)
                                if last_check and p.get("first_seen") == last_check)
    todo = [p for p in located(features) if alert_id(p) not in sent and alert_id(p) not in held
            and float(p.get("confidence", 0)) >= min_confidence and p.get("class_name") != SAND and not is_old(p, last_check)]

    areas = by_area(todo)
    for zone in [z for z in areas if found[z] > limit]:
        held |= {alert_id(p) for p in areas.pop(zone)}
        print(f"::warning::{found[zone]} new places at once in {zone}, more than {limit}. That looks like dust, rain or a bad image, "
              "so no message was sent. The alerts are on the map: check them there, then run this workflow again with "
              "'Send the messages that were held back' ticked.")
    if areas and wait and not dry_run:
        wait_for_site()

    count = alerts = 0
    for zone, group in areas.items():
        body = build_area_notification(group, app_id or "YOUR-APP-ID", site)
        if dry_run:
            show(body)
        elif send(api_key, body):
            sent |= {alert_id(p) for p in group}
            write_ids(SENT_FILE, sent)   # at once, so nothing is ever sent twice
        else:
            continue
        count += 1
        alerts += len(group)

    if not dry_run:
        write_ids(SENT_FILE, sent)
        if held or HELD_FILE.exists():
            write_ids(HELD_FILE, held)
    print(f"{count} message(s) {'printed' if dry_run else 'sent'}, for {alerts} new alert(s).")
    return count


def send_held(dry_run=False):
    """Send what the dust check held back: one message per area, without the alerts the team has marked as
    a false alarm or as probably permitted, and without unchecked ones the AI calls moving sand."""
    app_id = os.environ.get("ONESIGNAL_APP_ID", "")
    api_key = os.environ.get("ONESIGNAL_API_KEY", "")
    if not dry_run and not (app_id and api_key):
        print("Notifications not set up (ONESIGNAL_APP_ID, ONESIGNAL_API_KEY). Skipping.")
        return 0
    held = read_ids(HELD_FILE)
    if not held or not ALERTS_FILE.exists():
        print("No messages are being held back.")
        return 0
    sent = read_ids(SENT_FILE)
    rows = [p for p in located(json.loads(ALERTS_FILE.read_text(encoding="utf-8")).get("features", [])) if alert_id(p) in held]
    count, failed = 0, set()
    for zone, group in by_area(worth_sending(rows)).items():
        body = build_area_notification(group, app_id or "YOUR-APP-ID", website_url())
        if dry_run:
            show(body)
        elif not send(api_key, body):
            failed |= {alert_id(p) for p in group}   # tried again the next time
            continue
        count += 1
    if not dry_run:
        write_ids(SENT_FILE, sent | (held - failed))
        write_ids(HELD_FILE, failed)
    print(f"{count} held message(s) {'printed' if dry_run else 'sent'}.")
    return count


def resend_newest(dry_run=False, min_confidence=MIN_CONFIDENCE):
    """Send the newest alert again, whether or not it was sent before (never one the team has marked as a
    false alarm or as probably permitted). For screen recordings and live demos. It goes to everyone who chose that area or "All areas", so use it while
    only team phones are signed up, or tell your subscribers first. sent_alerts.json is not changed."""
    app_id = os.environ.get("ONESIGNAL_APP_ID", "")
    api_key = os.environ.get("ONESIGNAL_API_KEY", "")
    if not dry_run and not (app_id and api_key):
        print("Notifications not set up (ONESIGNAL_APP_ID, ONESIGNAL_API_KEY). Skipping.")
        return 0
    if not ALERTS_FILE.exists():
        print(f"No alerts file at {ALERTS_FILE}. Run the detection first.")
        return 0
    alerts = [p for p in worth_sending(located(json.loads(ALERTS_FILE.read_text(encoding="utf-8")).get("features", [])))
              if float(p.get("confidence", 0)) >= min_confidence]
    if not alerts:
        print("No alert to send.")
        return 0
    props = max(alerts, key=lambda p: newest_first({"properties": p}))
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
    dry_run = "--dry-run" in sys.argv
    if "--resend" in sys.argv:
        resend_newest(dry_run=dry_run)
    elif "--held" in sys.argv:
        send_held(dry_run=dry_run)
    else:
        send_new_alerts(dry_run=dry_run, min_confidence=float(setting("min_confidence_to_alert", MIN_CONFIDENCE)),
                        first_send="--first-send" in sys.argv, wait="--wait" in sys.argv)


if __name__ == "__main__":
    main()

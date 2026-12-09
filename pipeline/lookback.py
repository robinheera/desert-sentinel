"""Desert Sentinel - look back to 2019.

Compares the same months of every year with the year before (for example
January to March 2020 with January to March 2019), in every watch zone,
from 2019 up to this year. It shows:
  - how many new change sites (dumping, digging, vehicle damage) appeared each year,
    which is your evidence of how big the problem is
  - past alerts the team can check against Google Earth's historical images,
    which gives you a real accuracy figure

Setup: the same as pipeline/run_detection.py (Earth Engine account and project ID
in pipeline/config.json). The AI classifier is used too if data/training.geojson exists.

Run:
  python pipeline/lookback.py

Writes:
  data/history.geojson      every change site found, with its year
                            (the website's alert map shows it under "Past years")
  data/history_summary.csv  sites and area per year and zone, for your pitch deck

Settings (optional) in pipeline/config.json, "lookback":
  first_year    first year compared (default 2019)
  season_start  first day of the months compared each year, MM-DD (default 01-01)
  season_end    day after the last day compared, MM-DD (default 04-01, so January to March)
"""

import csv
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_detection as rd  # noqa: E402  (same settings, zones and AI as the daily pipeline)

HISTORY_FILE = rd.ROOT / "data" / "history.geojson"
SUMMARY_FILE = rd.ROOT / "data" / "history_summary.csv"
TYPES = ["dump", "digging", "tracks", "unclassified"]


def settings(today):
    cfg = rd.CONFIG.get("lookback", {})
    first = int(cfg.get("first_year", 2019))
    start_md = cfg.get("season_start", "01-01")
    end_md = cfg.get("season_end", "04-01")
    # the last year whose months have fully passed
    ended_this_year = today >= dt.date.fromisoformat(f"{today.year}-{end_md}")
    last = today.year if ended_this_year else today.year - 1
    return first, last, start_md, end_md


def summarise(features):
    rows = {}
    for f in features:
        p = f.get("properties", {})
        key = (p.get("year"), p.get("zone") or "Unknown zone")
        row = rows.setdefault(key, {"sites": 0, "area": 0.0, **{t: 0 for t in TYPES}})
        row["sites"] += 1
        row["area"] += float(p.get("area_m2") or 0)
        kind = p.get("class_name") if p.get("class_name") in TYPES else "unclassified"
        row[kind] += 1
    return rows


def main():
    rd.init_earth_engine()
    today = dt.date.today()
    first, last, start_md, end_md = settings(today)
    if last <= first:
        sys.exit(f"Nothing to compare: first_year {first} must be before {last}.")

    zones = rd.make_zones()
    print("Preparing the AI classifier...")
    classifier = rd.train_classifier(zones, rd.date_windows(today))

    found_all, compared, skipped = [], [], []
    for year in range(first + 1, last + 1):
        period = (f"{year - 1}-{start_md}", f"{year - 1}-{end_md}", f"{year}-{start_md}", f"{year}-{end_md}")
        print(f"\nComparing {year - 1} with {year}...")
        found = rd.detect_between(zones, period, classifier, required=False)
        if found is None:
            print("  Skipped: no clear images in one of the two periods.")
            skipped.append(year)
            continue
        compared.append(year)
        for f in found:
            f.pop("id", None)
            f.setdefault("properties", {})["year"] = year
        print(f"  {len(found)} change site(s) found.")
        found_all.extend(found)

    HISTORY_FILE.parent.mkdir(exist_ok=True)
    HISTORY_FILE.write_text(json.dumps({
        "type": "FeatureCollection",
        "years_compared": compared,
        "years_skipped": skipped,
        "months": f"{start_md} to {end_md} (end date not included)",
        "features": found_all}, indent=1), encoding="utf-8")

    rows = summarise(found_all)
    for year in compared:   # keep years with no sites, so charts show the zeros
        for z in rd.CONFIG["zones"]:
            rows.setdefault((year, z["zone"]), {"sites": 0, "area": 0.0, **{t: 0 for t in TYPES}})
    with SUMMARY_FILE.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["year", "zone", "sites", "total_area_m2"] + TYPES)
        for (year, zone), r in sorted(rows.items(), key=lambda kv: (kv[0][0], kv[0][1])):
            w.writerow([year, zone, r["sites"], round(r["area"])] + [r[t] for t in TYPES])

    print(f"\n{len(found_all)} change sites from {first} to {last}.")
    for year in range(first + 1, last + 1):
        if year in skipped:
            print(f"  {year}: skipped (no clear images)")
        else:
            print(f"  {year}: {sum(r['sites'] for (y, _), r in rows.items() if y == year)}")
    print(f"Saved {HISTORY_FILE} and {SUMMARY_FILE}.")
    print("Next: open the website's alert map, choose 'Past years', and check alerts against "
          "Google Earth's historical images (Real or False alarm) to get your accuracy figure.")


if __name__ == "__main__":
    main()

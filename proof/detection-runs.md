# Detection runs

All runs were on 9 December 2026, using Sentinel-2 images (Copernicus) in Google Earth Engine.

## Run 1: Earth Engine script
- Before: January to March 2024. After: September to November 2026.
- Result: 278 change patches.
- Most were on farms and around houses (normal changes), so they would be false alarms.
- Fix: skip farms, trees and buildings (plants seen in the images, plus the ESA WorldCover map), and compare the same months one year apart.
- Screenshot: run1-278-changes.png

## Run 2: Earth Engine script
- Before: September to November 2025. After: September to November 2026.
- Result: 264 change patches (187 Madinat Zayed outskirts, 77 Liwa edge). Farm plots are now skipped.
- Most of the rest are new houses in Madinat Zayed and sandy gaps between farms in Liwa.
- These 264 alerts are the Earth Engine alerts on the website's map (data/alerts.geojson).

## Run 3: Earth Engine script
- Same dates, now also skipping buildings with the Dynamic World land map.
- Result: 263 change patches. Dynamic World sees most new villas as bare sand, so it removed only 1.
- Next: leave out the towns and the farm belt completely.

## Automatic pipeline: latest alerts
- Command: python pipeline/run_detection.py --no-alerts
- Before: 27 July to 25 October 2026 (46 clear images). After: 25 October to 9 December 2026 (15 clear images).
- Result: 77 change patches, 74 new alerts added to the map, each with the date first seen.

## Look-back to 2019
- Command: python pipeline/lookback.py (January to March of each year compared with the year before)
- Result: 1,263 change sites (2020: 132, 2021: 129, 2022: 180, 2023: 100, 2024: 180, 2025: 269, 2026: 273). Towns and farms are still included, and the sites are not checked yet.
- Full output: run_log.txt

## Three clear sites
- Before and after images of three sites are in sites/, with notes in sites/sites.md.

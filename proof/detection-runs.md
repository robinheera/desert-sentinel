# Detection runs

The runs of 9 and 10 December 2026, and the weekly check of 23 December. All of them use Sentinel-2 images (Copernicus) in Google Earth Engine.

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
- 31 of these alerts are still on the website's map (data/alerts.geojson). The rest were inside the towns and farm belt and were removed on 10 December.

## Run 3: Earth Engine script
- Same dates, now also skipping buildings with the Dynamic World land map.
- Result: 263 change patches. Dynamic World sees most new villas as bare sand, so it removed only 1.
- Next: leave out the towns and the farm belt completely.

## Automatic pipeline, run 1: latest alerts (9 December)
- Command: python pipeline/run_detection.py --no-alerts
- Before: 27 July to 25 October 2026 (46 clear images). After: 25 October to 9 December 2026 (15 clear images).
- Result: 77 change patches, 74 new alerts added to the map, each with the date first seen.
- Full output: run_log.txt, section 2

## Look-back to 2019, run 1 (9 December)
- Command: python pipeline/lookback.py (January to March of each year compared with the year before)
- Result: 1,263 change sites (2020: 132, 2021: 129, 2022: 180, 2023: 100, 2024: 180, 2025: 269, 2026: 273). Towns and farms were still included.
- Full output: run_log.txt, section 1

## Towns and farm belt left out (10 December)
- Four skip areas are no longer watched: Madinat Zayed town, Madinat Zayed's west housing and farms, the Liwa farm belt and a desert camp near Liwa. They are in pipeline/config.json and show grey on the map.
- Area watched: 454 km2 before, 224 km2 now.
- The pipeline now compares the last 45 days with the same 45 days a year earlier, so the sun angle and season match (the lesson from Run 1).

## Look-back to 2019, run 2 (10 December)
- Result: 217 change sites (2020: 38, 2021: 38, 2022: 34, 2023: 16, 2024: 25, 2025: 26, 2026: 40), down from 1,263. Not checked yet.
- Full output: run_log.txt, section 3

## Automatic pipeline, run 2: latest alerts (10 December)
- Before: 26 October to 10 December 2025 (18 clear images). After: 26 October to 10 December 2026 (15 clear images).
- 305 of the 338 earlier alerts were inside the skip areas, so they were removed. 33 were kept (31 from Earth Engine run 2 and 2 from the pipeline's run 1).
- Result: 45 change patches. 25 were new places and were added; the other 20 were already on the map.
- The map now has 58 latest alerts.
- Full output: run_log.txt, section 4

## Weekly check on GitHub Actions: latest alerts (23 December)
- Before: 8 November to 23 December 2025. After: 8 November to 23 December 2026.
- Result: 5 new alerts were added, all near Madinat Zayed. The map now has 63 latest alerts.
- The team checked all 5 on 24 December: 4 are real damage, on or next to a track and a digging site that were already on the map, and 1 is a false alarm (data/checks.json).
- Full output: the public log on GitHub, Actions, Weekly satellite check

## Three clear sites
- Before and after images of three sites are in sites/, with notes in sites/sites.md.

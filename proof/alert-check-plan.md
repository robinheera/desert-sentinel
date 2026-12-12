# Alert check plan

We chose which alerts to check by their place in the alert map's list only, before we marked any alert as Real or False alarm. The date this file was first committed shows when.

## How we chose them

- The alerts to choose from: all 58 latest alerts, plus the past-year alerts from 2023 (16) and 2025 (26). That makes 100.
- That is more than 60, so we check every second alert in each list, starting with the 1st: 29 latest, 8 from 2023 and 13 from 2025. That makes 50.
- The list puts the highest confidence first. To see the same order on the alert map, set **Show** to Latest alerts (or Past years and the year), leave **Area**, **Type** and **Status** on All, and leave **Minimum confidence** at 0%.

| List | Alerts in the list | We check | Places in the list |
|---|---|---|---|
| Latest alerts | 58 | 29 | 1st, 3rd, 5th and so on, to the 57th |
| Past years: 2023 | 16 | 8 | 1st, 3rd, 5th and so on, to the 15th |
| Past years: 2025 | 26 | 13 | 1st, 3rd, 5th and so on, to the 25th |

## The rule

- **Real:** new dumped waste, new digging or sand removal, or new vehicle tracks across untouched sand. We also note which of the three it is.
- **False alarm:** everything else, such as moving dunes, shadows, new farms, buildings or roads.
- **Not sure:** a second team member looks too. If we still can't agree, or no image shows the place after the alert's dates, we leave the alert unchecked and write the reason below.

## How we check each alert

1. Open the alert from the list, press **Open in Google Earth** and turn on its historical imagery. Look at an image from just before the alert's Before dates and one from just after its After dates.
2. If Google Earth has no image after the After dates, use the alert map's own before-and-after satellite images (**Compare here**).
3. Mark the alert Real (with its type) or False alarm on the alert map.

## Second check

Before our results are published, a second team member checks 10 of the same alerts on their own device, without seeing the first answers, and writes their answers on paper:

- Latest alerts: the 1st, 11th, 21st, 31st, 41st and 51st
- Past years 2023: the 3rd and 13th
- Past years 2025: the 7th and 17th

Result (filled in after checking): we agreed on all 9 alerts that had a first answer. The 10th, 2023's 13th, was not checked the first time (see Left unchecked), so it could not be compared.

## Left unchecked

Filled in after checking.

| List | Place in the list | Why |
|---|---|---|
| Past years: 2023 | 13th | The 14th alert, which has the same confidence (31%), was opened by mistake, so the 13th was not checked |

## Results (12 December 2026)

One team member checked the alerts in Google Earth's historical imagery, and used the alert map's own before-and-after images where Google Earth had no image after the alert's dates.

| List | Chosen | Checked | Real damage | False alarm | Real share |
|---|---|---|---|---|---|
| Latest alerts | 29 | 29 | 15 | 14 | 52% |
| Past years: 2023 | 8 | 7 | 2 | 5 | 29% |
| Past years: 2025 | 13 | 13 | 6 | 7 | 46% |
| **All** | **50** | **49** | **23** | **26** | **47%** |

Real damage by type: 11 vehicle tracks, 7 dumped waste and 5 digging.

- 2023's 3rd alert sits on exactly the same spot as a 2022 alert, so the map shows the same answer on both. Only the 2023 alert is counted. Because of this, the map's live figure for past years counts that answer twice (8 real of 21 instead of 8 of 20).
- A few checks were made by mistake on alerts outside the 50, mostly where outlines overlap. They were removed before publishing and are not counted.
- `proof/desert_sentinel_accuracy.csv` is the alert map's accuracy table with two columns added: `check_no` (the alert's number on the check list, 1 to 50) and `note`. For false alarms its `team_type` says `not damage`. The map's own files call this class `natural sand`.
- The checks are published in `data/checks.json`, and the 49 labelled alerts are in `data/training.geojson` for the classifier.

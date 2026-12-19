# Desert Sentinel: guide for judges

Desert Sentinel finds new dumping, digging and vehicle damage in Al Dhafra's open desert from free satellite images, and alerts the people who can act. This page puts everything you need to judge it in one place.

| Open it | Link |
|---|---|
| 🌐 Live site (the working MVP) | https://robinheera.github.io/desert-sentinel/ |
| 🎬 Demo video | https://youtu.be/EZWrs40wKlo |
| 🎥 Tester video (two testers on their own phones) | https://www.youtube.com/watch?v=85sOlbf6y2E |
| 🔔 Recording of the first live alert reaching a phone | [`proof/alerts/first-alert.mp4`](proof/alerts/first-alert.mp4) |
| 📊 Pitch deck | [PDF](pitch/desert-sentinel-pitch.pdf) · [PowerPoint](pitch/desert-sentinel-pitch.pptx) |
| ⚙️ Weekly automatic runs on GitHub | [Actions: Weekly satellite check](https://github.com/robinheera/desert-sentinel/actions/workflows/weekly-check.yml) |

Desert Sentinel is software only, so there is no hardware to show. The videos above show it working. Numbers on this page are as of 16 to 18 December 2026.

---

## See it working in 5 minutes

1. **Home:** https://robinheera.github.io/desert-sentinel/ shows the newest alert on a turning globe, the km² watched and the date of the last satellite check.
2. **Alert map:** https://robinheera.github.io/desert-sentinel/#map. Open any alert. Its box shows the satellite images from **before and after**, with a ring around what changed. Tap them to flick between the two. Under them you see **the AI's check, the team's check and whether they agree**.
3. **Past years:** on the map, switch to *Past years* to see new change sites in every year since 2019.
4. **Inspector mode:** open https://robinheera.github.io/desert-sentinel/#inspector and mark any alert *Real damage* or *False alarm*. The accuracy updates at once. Your marks stay only on your device. `#inspector-off` turns it off again.
5. **Report damage:** https://robinheera.github.io/desert-sentinel/#report. Pin a spot and send it. It goes to the team's Microsoft Form, so test reports are fine.
6. **Get alerts:** https://robinheera.github.io/desert-sentinel/#alerts. Choose an area and turn on notifications. They are real web push notifications, sent when the weekly check finds something new there.
7. Press the language button to switch the whole site to **Arabic**.

---

## How it works

<p align="center"><img src="docs/how-it-works.png" width="600" alt="How Desert Sentinel works: every Wednesday GitHub Actions builds before and after Sentinel-2 images in Google Earth Engine, finds sharp changes, leaves out normal change, sorts them with an AI classifier and saves new alerts. The website and web push reach inspectors, landowners, residents and drivers. Their checks and reports go back to the team, and the AI learns from them on the next run."></p>

<details>
<summary>Diagram source (Mermaid), for editing</summary>

```text
flowchart TD
    subgraph W["Every Wednesday, by itself, on GitHub Actions"]
        EE["Free Sentinel-2 satellite images<br/>last 45 days vs the same days a year earlier<br/>built in Google Earth Engine"] --> CH["Find sharp changes<br/>brightness or Bare Soil Index<br/>patches of 8+ pixels, about 800 m²"]
        CH --> MASK["Leave out normal change<br/>farms, trees, buildings,<br/>towns and farm belt"]
        MASK --> AI["AI classifier, a random forest<br/>dumped waste, digging,<br/>vehicle tracks or moving sand"]
        AI --> SAVE["Save new alerts, drop moving sand<br/>data/alerts.geojson"]
    end
    SAVE --> SITE["Website on GitHub Pages<br/>map with before and after"]
    SAVE --> PUSH["Web push with OneSignal<br/>only for the areas people chose"]
    SITE --> PEOPLE["Inspectors, landowners,<br/>residents, drivers"]
    PUSH --> PEOPLE
    PEOPLE -->|"Report damage, Cleared now"| FORM["Team's Microsoft Form"]
    PEOPLE -->|"Real damage or False alarm"| CHECKS["Team checks<br/>data/checks.json, data/training.geojson<br/>the AI learns from them on the next run"]
    FORM --> CHECKS
    CHECKS -.-> AI
```

</details>

There is no server and no database. Everything the website shows is a static file in this repository, served by GitHub Pages. The only outside services are Google Earth Engine, GitHub Actions and Pages, OneSignal (notifications) and Microsoft Forms (reports), all on free plans.

### How the data is structured

| File | What it holds |
|---|---|
| [`pipeline/config.json`](pipeline/config.json) | The 2 watch zones, the skip areas (towns, farm belt, a desert camp) and every setting: 45-day windows compared with last year, a change of more than 0.08 in brightness or the Bare Soil Index, patches of at least 8 pixels, 10 m pixels |
| [`data/alerts.geojson`](data/alerts.geojson) | One feature per alert: its outline, zone, centre (lat, lon), size in m², the before and after dates, the change in brightness and Bare Soil Index, the change strength and the AI's type |
| [`data/checks.json`](data/checks.json) | The team's checks, keyed by the alert's centre: *real* or *false*, and the type of damage |
| [`data/training.geojson`](data/training.geojson) | The 81 checked alerts the AI learns from |
| [`data/history.geojson`](data/history.geojson), [`data/history_summary.csv`](data/history_summary.csv) | Change sites found by the look-back, by year |
| [`notify/sent_alerts.json`](notify/sent_alerts.json) | Alerts already sent, so nobody gets the same alert twice |

---

## Technical notes

### Where the code is

| Part | File | What it does |
|---|---|---|
| Satellite pipeline | [`pipeline/run_detection.py`](pipeline/run_detection.py) | One command: builds the before and after images, finds changes, masks normal change, trains and runs the classifier, saves new alerts, gives every alert a type, then sends notifications |
| Look-back to 2019 | [`pipeline/lookback.py`](pipeline/lookback.py) | Compares January to March of every year with the year before |
| Earth Engine script | [`earth-engine/change_detection.js`](earth-engine/change_detection.js) | A hand-run version of the detection for Earth Engine's Code Editor: shows each layer on a map and exports the alerts |
| Notifications | [`notify/send_alerts.py`](notify/send_alerts.py) | Sends one web push per new alert through OneSignal, only to the area's subscribers. Python standard library only |
| Weekly automation | [`.github/workflows/weekly-check.yml`](.github/workflows/weekly-check.yml) | Runs the pipeline every Wednesday at 06:23 UAE time, saves the new alerts under a team member's name and republishes the site |
| Website | [`index.html`](index.html), [`assets/app.js`](assets/app.js), [`assets/i18n.js`](assets/i18n.js), [`assets/globe.js`](assets/globe.js), [`assets/style.css`](assets/style.css) | A one-page web app with a Leaflet map. Pages are `#home`, `#map`, `#report`, `#alerts`, `#how` and `#about`. All English and Arabic text is in `i18n.js` |
| Installs as an app | [`manifest.webmanifest`](manifest.webmanifest), [`OneSignalSDKWorker.js`](OneSignalSDKWorker.js) | Adds it to a phone's home screen, keeps the latest alerts for use with no signal, and receives notifications |

### How to run it

1. **The website, no setup:** open the live site. To run it on your own computer, run `python3 -m http.server 8000` in the repository folder and open http://localhost:8000. It needs this small local server, because the page loads its data files.
2. **Notifications, no keys needed:** `python3 notify/send_alerts.py --dry-run` prints what would be sent. Today it prints 0, because all 58 alerts have already been sent.
3. **The satellite pipeline** needs a free Earth Engine account for non-commercial use:
   ```bash
   pip install -r requirements.txt
   earthengine authenticate
   # put your own Google Cloud project ID in pipeline/config.json ("earth_engine_project")
   python3 pipeline/run_detection.py --no-alerts   # find, sort and save alerts, without notifications
   python3 pipeline/lookback.py                    # look back to 2019
   ```
4. **Or watch it run on GitHub, with nothing to install:** the [weekly runs](https://github.com/robinheera/desert-sentinel/actions/workflows/weekly-check.yml) all succeeded, and each one saved its alerts in a commit called *Weekly satellite check (automatic)*.

The full setup, including the GitHub secrets for the weekly run, is in the [README](README.md#how-to-run-it). Day-to-day running and fixes are in the [handover guide](docs/HANDOVER.md).

---

## What is new, and where to see it

1. **Made for bare desert.** It compares brightness and the Bare Soil Index across the same weeks a year apart, so the sun angle and dune shadows match and don't show up as change. See `date_windows` and `add_indices` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L63-L113).
2. **It ignores normal change before it alerts.** Plant cover, the ESA WorldCover map, Dynamic World buildings in either period (which catches houses built since 2021) and the skip areas are masked out first. 305 of 338 earlier alerts were in towns and the farm belt, so this matters. See `skip_area_image` and `desert_only` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L142-L176).
3. **An AI that learns from our checks and drops moving sand.** A random forest is trained on every alert the team has checked, with at most 10 pixels from each so big alerts don't outweigh small ones. New changes it calls moving sand are not alerted. Tested on 29 alerts it labelled before we checked them, it was right on 25 (86%). See `train_classifier` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L192-L265).
4. **The AI's check and the team's check side by side.** Every alert box shows both, and whether they agree. The team's checks are published and become training data for the next weekly run. See `aiCheckHtml` and `aiCheckedHtml` in [`assets/app.js`](assets/app.js#L868-L891).
5. **Alerts for everyone, by area, with no phone number.** Landowners and residents choose an area and get a web push only for that area. See `zone_tag` in [`notify/send_alerts.py`](notify/send_alerts.py#L56-L92).
6. **It runs by itself, at no cost.** Find, sort, save, publish and notify happen every Wednesday with nobody pressing a button. See [`.github/workflows/weekly-check.yml`](.github/workflows/weekly-check.yml).

Free tools today either need someone to compare images by eye (Google Earth, Copernicus Browser) or are made for forest loss (Global Forest Watch). The full comparison is in the [README](README.md#existing-solutions-and-how-ours-is-different).

---

## What is real

There is no sample or made-up data anywhere on the site.

| Part | Status |
|---|---|
| Satellite images and alerts | ✅ **Real.** All 58 alerts on the map come from real Sentinel-2 images of 224 km² in 2 zones |
| The team's checks | ✅ **Real**, done in Google Earth's historical imagery, **not on the ground.** All 58 alerts are checked: 31 are real damage |
| AI types | ✅ **Real model output.** Alerts added by future weekly runs show the AI's check until the team checks them |
| Weekly automatic check | ✅ **Live.** 3 runs so far, all succeeded. The next one is on Wednesday 23 December |
| Notifications | ✅ **Live.** The first alert reached a phone on 10 December ([recording](proof/alerts/first-alert.mp4)). 11 devices were signed up on 18 December, including our own and our testers' phones |
| Report damage and Cleared now | ✅ **Live.** Reports go to the team's Microsoft Form |
| Past years | ✅ **Real detections**, 217 sites since 2019, **not yet checked** |
| Testers | ✅ **Real people:** one grew up in Al Dhafra, the other is a civil engineer working on a project there. Both agreed to take part. Names, phone numbers and faces are left out. See [`proof/testers/`](proof/testers/README.md) |
| Partner | ✅ **Real signed letter** from Green Valley Bottled Drinking Water, 17 December. See [`partnership/`](partnership/README.md). The 3 sign-ups after its owner shared our link are anonymous, so we can't confirm each one is a driver |
| Ground photos in [`proof/ground/`](proof/ground/) | ✅ **Real photos** of the same kinds of damage, taken by our team near Al Ain, **outside our watch zones**. They are not alerts on the map |

**Limits:** 10 m pixels find truckload dumps, pits and track networks, not single bags. Some moving sand still gets through. An alert means "go and look", not proof of a violation. More in the [README](README.md#limits).

---

## All the proof

| What | Where |
|---|---|
| Testers' answers, test reports, what we changed and the second round | [`proof/testers/README.md`](proof/testers/README.md) |
| Accuracy checks: the plan, the first 49 checks and all checks since | [`proof/alert-check-plan.md`](proof/alert-check-plan.md), [`proof/desert_sentinel_accuracy.csv`](proof/desert_sentinel_accuracy.csv), [`data/checks.json`](data/checks.json) |
| Detection runs and their log | [`proof/detection-runs.md`](proof/detection-runs.md), [`proof/run_log.txt`](proof/run_log.txt) |
| Before and after images of 3 sites | [`proof/sites/sites.md`](proof/sites/sites.md) |
| Partner letter | [`partnership/Green-Valley-letter.pdf`](partnership/Green-Valley-letter.pdf) |
| Everything in the proof folder | [`proof/README.md`](proof/README.md) |

**AI tools used:** Claude (Anthropic) for planning, research, code drafting, and drafting the README, the pitch deck, the handover guide and this page. Every commit was made by a team member.

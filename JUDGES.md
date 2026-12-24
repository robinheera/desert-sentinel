# Desert Sentinel: guide for judges

Desert Sentinel finds new dumping, digging and vehicle damage in Al Dhafra's open desert from free satellite images, and alerts the people who can act. This page puts everything you need to judge it in one place.

| Open it | Link |
|---|---|
| 🌐 Live site (the working MVP) | https://robinheera.github.io/desert-sentinel/ |
| 🎬 Demo video | https://youtu.be/EZWrs40wKlo |
| 🎬 The new version in one minute (24 December, no sound) | https://robinheera.github.io/desert-sentinel/docs/demo-24-december.mp4 |
| 🎥 Tester video (two testers on their own phones) | https://www.youtube.com/watch?v=85sOlbf6y2E |
| 🔔 A real alert arriving on a phone and opening the map | [`proof/alerts/`](proof/alerts/README.md) |
| 📊 Pitch deck | [PDF](pitch/desert-sentinel-pitch.pdf) · [PowerPoint](pitch/desert-sentinel-pitch.pptx) |
| ⚙️ Weekly automatic runs on GitHub | [Actions: Weekly satellite check](https://github.com/robinheera/desert-sentinel/actions/workflows/weekly-check.yml) |

Desert Sentinel is software only, so there is no hardware to show. The videos above show it working. Numbers on this page are as of 24 December 2026, unless a line says otherwise. The weekly check of 23 December added 5 alerts. We checked all 5 the next day, and 4 are real damage.

---

## See it working in 5 minutes

1. **Home:** https://robinheera.github.io/desert-sentinel/ opens from orbit down to the newest alert, on a real satellite picture with a ring on every place that changed. Beside it are the km² watched and the date of the last satellite check. *(New design, 23 December.)*
2. **Alert map:** https://robinheera.github.io/desert-sentinel/#map. Open any alert. Beside the map it shows the satellite images from **before and after**, with a ring around what changed. Tap them to flick between the two. Under them you see **the AI's check, the team's check and whether they agree**.
   - **New since 19 December:** beside before and after there is **Latest**, the newest clear satellite picture of that spot, and under it the **next steps**: directions, the next check's date and, where it still looks like damage, who to call and what to say.
   - **Also new:** turn on **Only places worth a visit**. It hides false alarms, moving sand and works that are probably permitted, such as a new power line. Then press **Plan my route**: those places become numbered stops, in a short order to drive, with a Google Maps link. [Everything we improved since then](README.md#what-we-improved-since-19-december)
3. **Past years:** on the map, switch to *Past years* to see new change sites in every year since 2019.
4. **Inspector view:** open https://robinheera.github.io/desert-sentinel/#inspector (or switch it on at the bottom of the About page) and mark any alert *Real damage* or *False alarm*. The accuracy updates at once. Your marks stay only on your device. *Back to public view*, in the bar at the top, turns it off again.
5. **Report damage:** https://robinheera.github.io/desert-sentinel/#report. Pin a spot and send it. It goes to the team's Microsoft Form, so test reports are fine.
6. **Get alerts:** https://robinheera.github.io/desert-sentinel/#alerts. Choose an area and turn on notifications. They are real web push notifications: a thank-you message at once, then one message when the weekly check finds something new there.
7. Press the language button to switch the whole site to **Arabic**.

---

## How it works

![How Desert Sentinel works. Every Wednesday at 06:23 UAE time, GitHub Actions runs five steps by itself: get free Sentinel-2 images, find sharp changes, skip normal change, let the AI sort each change, then publish and alert. New alerts reach inspectors, landowners, residents and delivery drivers, and every check the inspectors make teaches the AI again. It all runs on free plans, at AED 0 a month.](docs/how-it-works.png)

There is no server and no database. Everything the website shows is a static file in this repository, served by GitHub Pages. The only outside services are Google Earth Engine, GitHub Actions and Pages, OneSignal (notifications), Microsoft Forms (reports), and the map pictures: Esri, EOX and Microsoft's Planetary Computer (the latest picture). All are on free plans.

### How the data is structured

| File | What it holds |
|---|---|
| [`pipeline/config.json`](pipeline/config.json) | The 2 watch zones, the skip areas (towns, farm belt, a desert camp) and every setting: 45-day windows compared with last year, a change of more than 0.08 in brightness or the Bare Soil Index, patches of at least 8 pixels, 10 m pixels |
| [`data/alerts.geojson`](data/alerts.geojson) | One feature per alert: its outline, zone, centre (lat, lon), size in m², the before and after dates, the change in brightness and Bare Soil Index, the change strength and the AI's type |
| [`data/checks.json`](data/checks.json) | The team's checks, keyed by the alert's centre: *real* or *false*, the type of damage, and *permitted* for works that are probably allowed |
| [`data/permitted.geojson`](data/permitted.geojson) | The shared permit map: areas and routes where work is allowed. Empty until an authority gives us its map |
| [`data/training.geojson`](data/training.geojson) | The 85 checked examples the AI learns from |
| [`data/history.geojson`](data/history.geojson), [`data/history_summary.csv`](data/history_summary.csv) | Change sites found by the look-back, by year |
| [`notify/sent_alerts.json`](notify/sent_alerts.json) | Alerts already sent, so nobody gets the same alert twice. Messages held back by the dust check wait in `held_alerts.json`, once there are any |

---

## Technical notes

### Where the code is

| Part | File | What it does |
|---|---|---|
| Satellite pipeline | [`pipeline/run_detection.py`](pipeline/run_detection.py) | One command: builds the before and after images, finds changes, masks normal change, trains and runs the classifier, saves new alerts and gives every alert a type |
| Look-back to 2019 | [`pipeline/lookback.py`](pipeline/lookback.py) | Compares January to March of every year with the year before |
| Earth Engine script | [`earth-engine/change_detection.js`](earth-engine/change_detection.js) | A hand-run version of the detection for Earth Engine's Code Editor: shows each layer on a map and exports the alerts |
| Notifications | [`notify/send_alerts.py`](notify/send_alerts.py) | Sends one web push per area with new alerts through OneSignal, only to the area's subscribers. Leaves out moving sand, and holds a message back when far too many places change at once. Python standard library only |
| Weekly automation | [`.github/workflows/weekly-check.yml`](.github/workflows/weekly-check.yml) | Runs the pipeline every Wednesday at 06:23 UAE time, saves the new alerts under a team member's name, republishes the site and, once the site shows them, sends the notifications |
| Website | [`index.html`](index.html), [`assets/app.js`](assets/app.js), [`assets/i18n.js`](assets/i18n.js), [`assets/hero.js`](assets/hero.js), [`assets/globe.js`](assets/globe.js), [`assets/style.css`](assets/style.css) | A one-page web app with a Leaflet map. Pages are `#home`, `#map`, `#report`, `#alerts`, `#how` and `#about`. All English and Arabic text is in `i18n.js` |
| Installs as an app | [`manifest.webmanifest`](manifest.webmanifest), [`OneSignalSDKWorker.js`](OneSignalSDKWorker.js) | Adds it to a phone's home screen, keeps the latest alerts and our satellite pictures for use with no signal, and receives notifications |

### How to run it

1. **The website, no setup:** open the live site. To run it on your own computer, run `python3 -m http.server 8000` in the repository folder and open http://localhost:8000. It needs this small local server, because the page loads its data files.
2. **Notifications, no keys needed:** `python3 notify/send_alerts.py --dry-run` prints what would be sent. Today it prints 0, because nothing new is waiting to be sent.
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

1. **Made for bare desert.** It compares brightness and the Bare Soil Index across the same weeks a year apart, so the sun angle and dune shadows match and don't show up as change. See `date_windows` and `add_indices` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L64-L112).
2. **It ignores normal change before it alerts.** Plant cover, the ESA WorldCover map, Dynamic World buildings in either period (which catches houses built since 2021) and the skip areas are masked out first. 305 of 338 earlier alerts were in towns and the farm belt, so this matters. See `skip_area_image` and `desert_only` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L143-L177).
3. **An AI that learns from our checks and drops moving sand.** A random forest is trained on every alert the team has checked, with at most 10 pixels from each so big alerts don't outweigh small ones. New changes it calls moving sand are not alerted. Tested on 29 alerts it labelled before we checked them, it was right on 25 (86%). See `train_classifier` in [`pipeline/run_detection.py`](pipeline/run_detection.py#L193-L264).
4. **The AI's check and the team's check side by side.** Every alert shows both, and whether they agree. The team's checks are published and become training data for the next weekly run. See `aiAgrees` and `aiRow` in [`assets/app.js`](assets/app.js#L1373-L1384).
5. **Alerts for everyone, by area, with no phone number.** Landowners and residents choose an area and get a web push only for that area. See `build_notification` in [`notify/send_alerts.py`](notify/send_alerts.py#L134-L180).
6. **From an alert to the road.** One button turns the places worth a visit into a route: nearby alerts become one stop, the stops are put in a short order, and Google Maps does the driving part. See `makeStops` and `orderStops` in [`assets/app.js`](assets/app.js#L1491-L1534).
7. **It runs by itself, at no cost.** Find, sort, save, publish and notify happen every Wednesday with nobody pressing a button. See [`.github/workflows/weekly-check.yml`](.github/workflows/weekly-check.yml).

Free tools today either need someone to compare images by eye (Google Earth, Copernicus Browser) or are made for forest loss (Global Forest Watch). The full comparison is in the [README](README.md#existing-solutions-and-how-ours-is-different).

---

## What is real

There is no sample or made-up data anywhere on the site.

| Part | Status |
|---|---|
| Satellite images and alerts | ✅ **Real.** All 63 alerts on the map come from real Sentinel-2 images of 224 km² in 2 zones |
| The team's checks | ✅ **Real**, done on satellite and aerial pictures, mostly in Google Earth's historical imagery, **not on the ground.** All 63 alerts are checked: 35 are real damage |
| AI types | ✅ **Real model output.** Alerts added by future weekly runs show the AI's check until the team checks them |
| Weekly automatic check | ✅ **Live**, every Wednesday. It first ran by itself on 16 December. [Every run and its result](https://github.com/robinheera/desert-sentinel/actions/workflows/weekly-check.yml) is public |
| Notifications | ✅ **Live.** The first alert reached a team phone on 10 December. [This recording](proof/alerts/README.md) shows that real alert, sent again so we could film it. 11 devices were signed up on 18 December, including our own and our testers' phones. On 23 December 3 of Green Valley's drivers and our three new testers turned on alerts too |
| Latest satellite picture, photo date and route | ✅ **Live.** The picture and the date are looked up when you open an alert. The route is worked out on your device from the alerts on the map |
| Report damage and Cleared now | ✅ **Live.** Reports go to the team's Microsoft Form |
| Past years | ✅ **Real detections**, 217 sites since 2019, **not yet checked** |
| Testers | ✅ **Five real people from outside our team.** One grew up in Al Dhafra, and one is a civil engineer working on a project there. They asked for four changes, we built them, and their score went from 3 to 4 out of 5. On 23 December [three new people](proof/testers/README.md#third-round-23-december-three-new-people), who had travelled to Liwa for the festival, gave it 4.3 on average. All five agreed to take part. Names, phone numbers and faces are left out |
| Partner | ✅ **Real signed letter** from Green Valley Bottled Drinking Water, 17 December, and **a written confirmation from its owner** on 19 December: he shared Desert Sentinel in his drivers' group chat, and thinks 3 or 4 drivers signed up. See [`partnership/`](partnership/README.md#the-owners-confirmation-19-december). Those sign-ups are anonymous, so we can't confirm each one is a driver. So on 23 December [we met 4 of his drivers](proof/green-valley-visit/README.md) at their pickup station, and **3 turned on alerts while we were there**. No driver has reported dumping yet |
| Ground photos in [`proof/ground/`](proof/ground/) | ✅ **Real photos** of the same kinds of damage, taken by our team near Al Ain, **outside our watch zones**. They are not alerts on the map |

**Limits:** 10 m pixels find truckload dumps, pits and track networks, not single bags. Some moving sand still gets through. An alert means "go and look", not proof of a violation. More in the [README](README.md#limits).

---

## All the proof

| What | Where |
|---|---|
| Testers' answers, test reports, what we changed, and the second and third rounds | [`proof/testers/README.md`](proof/testers/README.md) |
| Accuracy checks: the plan, the first 49 checks and all checks since | [`proof/alert-check-plan.md`](proof/alert-check-plan.md), [`proof/desert_sentinel_accuracy.csv`](proof/desert_sentinel_accuracy.csv), [`data/checks.json`](data/checks.json) |
| Detection runs and their log | [`proof/detection-runs.md`](proof/detection-runs.md), [`proof/run_log.txt`](proof/run_log.txt) |
| Before and after images of 3 sites | [`proof/sites/sites.md`](proof/sites/sites.md) |
| Partner letter and the owner's written confirmation | [`partnership/Green-Valley-letter.pdf`](partnership/Green-Valley-letter.pdf), [his message, 19 December](partnership/README.md#the-owners-confirmation-19-december) |
| Our visit to Green Valley's drivers, 23 December, with photos | [`proof/green-valley-visit/README.md`](proof/green-valley-visit/README.md) |
| Everything in the proof folder | [`proof/README.md`](proof/README.md) |

**AI tools used:** Claude (Anthropic) for planning, research, code drafting, and drafting the README, the pitch deck, the handover guide and this page. Every commit was made by a team member.

# Desert Sentinel

**Finding new dumping, digging and vehicle damage in Al Dhafra's desert, from space.**
Tatweer Hackathon Edition 2, Track 1: Environment.

## The problem

Al Dhafra's desert is being damaged by dumped construction and other waste, illegal digging, and vehicles driving into sensitive areas. Some of this damage is permanent: an Al Dhafra company was fined Dh150,000 for repeatedly damaging Al Barqa, rare flat-topped hills formed over millions of years that cannot be restored once damaged ([Gulf News](https://gulfnews.com/uae/environment/abu-dhabi-fines-company-dh150000-for-repeatedly-damaging-rare-desert-formations-1.500706311)). Tadweer's "Al Dhafra Deserves" campaign targets random dumping across the region ([Khaleej Times](https://www.khaleejtimes.com/uae/abu-dhabi/dispose-of-your-waste-properly-or-face-fines-of-up-to-dh100000-in-uae)).

Today, damage is found through campaigns, inspection teams and chance sightings. Al Dhafra is too large to patrol, so damage is often found late, or never.

## Our solution

Desert Sentinel compares free Sentinel-2 satellite images of chosen Al Dhafra zones. It flags patches where the ground changed sharply (new dumps, pits, track networks), sorts them with a trained classifier, and sends inspectors an alert with the location, size and before-and-after view.

**Who it's for:** government inspectors and municipality teams who protect Al Dhafra's land, and farm and landowners who want alerts for their own land.

## How it works

1. **Earth Engine script** (`earth-engine/change_detection.js`) builds clean before and after images, measures the change in brightness and in the Bare Soil Index, keeps patches of at least 8 pixels (about 800 m²), skips farms, trees, town areas and buildings (plants seen in the images, the ESA WorldCover map, and Dynamic World for houses built since 2021) because they change for normal reasons, and exports them as `alerts.geojson`.
2. **AI classifier**: a random forest learns to tell dumped waste, digging and vehicle tracks apart, and drops patches that are only moving sand. The team trains it on the website's alert map: mark an alert Real and pick its type, or mark it False alarm, then press "Download AI training file". Each label keeps the dates it was made in, so the AI measures it in the right satellite images. (Section 6 of the Earth Engine script can also make labels.)
3. **Website and app** (English and Arabic, one button to switch): a home page with a turning globe of Al Dhafra (it shows the newest alert with an Esri photo of the spot, the km² watched and the date of the last satellite check) and live numbers; an alert map with filters, a before-and-after satellite comparison slider and links to Google Earth's historical imagery; a report page where residents pin damage on a map and send it to the team; a Get alerts page; a plain explanation of how it works; and an about page. Inspectors mark each alert Real or False alarm, and the map calculates accuracy and downloads the accuracy table. The team publishes its checks in `data/checks.json`, so everyone who opens the website sees which alerts were confirmed and the accuracy so far. The map outlines each watch zone with its size in km², and every alert has a Share button and its own link, to send it to a landowner or an inspector. The website installs on a phone as an app (no app store needed) and opens even with a weak signal.
4. **Free app notifications** (`notify/send_alerts.py`): people choose their areas on the Get alerts page and turn on alerts. Each new alert is sent as a notification only to people who chose that area, through OneSignal's free web push service. Tapping it opens the map at that alert. No SMS and no phone numbers are collected.
5. **Automatic pipeline** (`pipeline/run_detection.py`) does steps 1, 2 and 4 in one command: it compares the last 45 days of images with the 90 days before, classifies the changes, adds only new alerts to `data/alerts.geojson` with the date first seen, and sends the notifications.
6. **Look-back to 2019** (`pipeline/lookback.py`): compares January to March of every year with the year before, from 2019 to now. It shows how many new change sites appeared each year (the size of the problem), and gives the team past alerts to check against Google Earth's historical images (a real accuracy figure). The alert map shows them under "Past years", with a bar for each year.

## How to run it

**Earth Engine**
1. Sign in at https://code.earthengine.google.com (free for non-commercial use).
2. Paste `earth-engine/change_detection.js` into a new script and press Run.
3. Adjust the watch zones and thresholds at the top of the script.
4. In the Tasks tab, run the `alerts` export, then download `alerts.geojson` from Google Drive into `data/`.
5. Optional: section 9 of the script prints before-and-after images for each zone and the text for `data/overlays.json`. Save them into `data/` to power the compare slider.

**Website**
- Turn on GitHub Pages for this repo (Settings → Pages → deploy from the main branch, root folder). The site appears at `https://<username>.github.io/desert-sentinel/`.
- Pages: `#home`, `#map`, `#report`, `#alerts`, `#how`, `#about`. `#map/23.67120,53.65520` opens the map at the alert at that latitude and longitude (notifications and the Share button use these links). On the map you can also use "Load alerts file" to open a GeoJSON file directly.
- Fill in the settings at the top of `assets/app.js`: the team WhatsApp number and/or report form link (for the Report page) and the OneSignal App ID (for alerts). Until they are filled in, the site tells visitors these open soon. The app can already be installed.
- All English and Arabic text is in `assets/i18n.js`. The chosen language is remembered on each visitor's device.

**Automatic pipeline (recommended)**
```
pip install -r requirements.txt
earthengine authenticate
# put your Google Cloud project ID (registered for Earth Engine) in pipeline/config.json
python pipeline/run_detection.py
git add data/alerts.geojson && git commit -m "New alerts" && git push
```
Zones, time windows and thresholds are in `pipeline/config.json`. The website reads the same file to draw the watch zones and add up the km² watched, so a new zone appears on the map as soon as it is added there.

**Train the AI**
1. Open the alert map (latest alerts or Past years). For each alert, use Google Earth's historical images to decide what it is.
2. Mark it **Real** and pick its type (Dumped waste, Digging, Vehicle tracks), or mark it **False alarm**. Label at least two types; 20 or more of each works best.
3. Press **Download AI training file** and save it as `data/training.geojson`.
4. Run the pipeline or the look-back again. It prints how many training pixels each type has, then classifies the alerts.

**Publish the team's checks**
Checks are first saved on the device that made them. To show them to everyone, press **Download team checks** on the alert map and save the file as `data/checks.json`, then commit it. The home page and the map then show the checked alerts and the accuracy on any device. The file has each alert's location, the verdict and the type, and no names.

**Look back to 2019**
```
python pipeline/lookback.py
git add data/history.geojson data/history_summary.csv && git commit -m "Look-back results" && git push
```
On the alert map, choose **Past years** to see every past change site, a bar for each year, and a year filter. **Compare here** on a past alert opens the yearly satellite maps from before and after that year. Check alerts Real or False alarm, then press **Download accuracy table** and save it in `proof/`. `data/history_summary.csv` gives sites and area per year and zone for the pitch deck. Settings: `"lookback"` in `pipeline/config.json`.

**Free app notifications (OneSignal)**
1. Make a free account at https://onesignal.com and create a **Web** app. Site URL: `https://<username>.github.io`. Choose the custom code setup.
2. Put the App ID in `assets/app.js` (`ONESIGNAL_APP_ID`) and your website address in `pipeline/config.json` (`website_url`).
3. The service worker file `OneSignalSDKWorker.js` is already in the repo root. Because the site lives in `/desert-sentinel/`, set the worker path and scope to `/desert-sentinel/` in OneSignal's advanced settings if it asks.
4. Copy the App API key from Settings → Keys & IDs. Never commit it.
```
export ONESIGNAL_APP_ID=your_app_id
export ONESIGNAL_API_KEY=your_app_api_key
python notify/send_alerts.py --dry-run   # preview
python notify/send_alerts.py             # send
```
On iPhone, notifications only work after the app is added to the home screen (iOS 16.4 or later) and opened from there. The Get alerts page explains this in both languages.

## Repository structure

```
index.html                         the website: home, alert map, report, get alerts, how it works, about
assets/app.js                      page switching, language, map, report form (settings at the top)
assets/i18n.js                     all English and Arabic text
assets/style.css                   website design
assets/globe.js                    the home page globe (land outlines: Natural Earth, public domain)
manifest.webmanifest, icons/       lets phones install the website as an app
OneSignalSDKWorker.js              notifications and offline copy of the app
data/alerts.geojson                exported alerts (add after running the script)
data/overlays.json                 optional before/after zone images
earth-engine/change_detection.js   satellite change detection, labelling and export
pipeline/run_detection.py          one-command detection, classification and alarms
pipeline/lookback.py               year-by-year look-back to 2019
pipeline/config.json               zones, time windows, thresholds and look-back settings
data/training.geojson              labelled alerts for the AI classifier (from the alert map)
data/checks.json                   the team's published checks (from the alert map)
data/history.geojson               past change sites found by the look-back
data/history_summary.csv           sites and area per year and zone
notify/send_alerts.py              free app notifications for new alerts
proof/                             accuracy table, tester videos, screenshots
partnership/                       letters or emails from Al Dhafra partners
```

## Proof

- `proof/desert_sentinel_accuracy.csv`: past and latest alerts checked against Google Earth's historical imagery, with the team's verdict and type.
- `data/checks.json`: the same checks, shown live on the website's home page and map.
- `data/history_summary.csv`: change sites found each year since 2019 in each watch zone.
- Videos of at least 2 real Al Dhafra testers using the map, turning on alerts and sending a report (with their consent, no names).
- One live alert from a fresh satellite image arriving as a notification.

## Image credits

The compare slider uses Sentinel-2 cloudless yearly maps by EOX IT Services GmbH (https://s2maps.eu, contains modified Copernicus Sentinel data) and Esri World Imagery. Credits show on the map.

## Limits

- Sentinel-2 pixels are about 10 m across, so it finds truckload dumps, pits and track networks, not single bottles or bags.
- Moving sand can look like change. The classifier and inspector feedback reduce false alarms.

## Existing solutions and how ours is different

To be completed before the final submission.

## AI tools used

- Claude (Anthropic): planning, research and code drafting.

## Team

Add each team member's name and role here.

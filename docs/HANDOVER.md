# Desert Sentinel: handover guide

Desert Sentinel runs by itself. Every Wednesday, GitHub runs the satellite check, the AI labels every alert and notifications go out. People only need to check alerts and fix problems. This guide is for whoever does that next: our team on its weekly turn, a new team member, or a partner in Al Dhafra who takes it over.

- **Live site:** https://robinheera.github.io/desert-sentinel/
- **Code:** this repository (MIT licence)
- **Setting up each part from scratch:** the README, section [How to run it](../README.md#how-to-run-it)

## 1. What runs where

| Part | Where it runs | What it does | Its settings |
|---|---|---|---|
| Website | GitHub Pages, from the `main` branch | Home, alert map, reports and alert sign-up, in English and Arabic | Top of `assets/app.js`. All text is in `assets/i18n.js` |
| Weekly satellite check | GitHub Actions, every Wednesday at 06:23 UAE time, sometimes a few hours later when GitHub is busy (and on demand) | Finds new changes, lets the AI label every alert, saves the results, waits until the website shows them and sends the notifications | `.github/workflows/weekly-check.yml`, `pipeline/config.json` |
| Satellite processing | Google Earth Engine, in the Google Cloud project named in `pipeline/config.json` | Builds the before and after images and measures the change | `pipeline/run_detection.py` |
| AI classifier | Inside each weekly run: a random forest in Earth Engine (50 trees) | Labels each alert as dumped waste, digging, vehicle tracks or moving sand, learning again from all the team's checks | `data/training.geojson` |
| Notifications | OneSignal (free web push) | Sends one message per area with new alerts, only to people who chose that area. Holds it back when more than 15 new places turn up at once (dust, rain or a bad image) | App ID in `assets/app.js`, sending in `notify/send_alerts.py`, the limit of 15 in `pipeline/config.json` |
| Damage reports | The team's Microsoft Form | Receives reports from residents. They never change the map by themselves | `REPORT_FORM_URL` in `assets/app.js` |
| Offline copy | `OneSignalSDKWorker.js` (the site's service worker) | Keeps the site, its latest alerts and our satellite pictures of both areas on the phone | Cache name `desert-sentinel-v8` |
| Latest pictures and photo dates | Microsoft's Planetary Computer and Esri, asked by the visitor's browser | The newest clear satellite picture of an alert, and the date of the sharp photo on the map. If they can't be reached, the site works without them | `PC_URL` and `PHOTO_URL` in `assets/app.js` |

## 2. Accounts and keys

Keys never go in this repository, in a chat or in a screenshot. They live only in GitHub's encrypted secrets.

| What | Where it is kept | Notes |
|---|---|---|
| Repository and GitHub Pages | github.com/robinheera/desert-sentinel | The owner and the collaborators (every team member) |
| `EE_SERVICE_ACCOUNT_KEY` | GitHub: Settings → Secrets and variables → Actions | The whole JSON key of the `desert-sentinel-weekly` service account |
| `ONESIGNAL_API_KEY` | Same place | Without it the check still runs, just without notifications |
| `COMMIT_NAME`, `COMMIT_EMAIL` | Same place, Variables tab | A team member's name and GitHub email, so the weekly saves are made under a team member's name |
| Google Cloud project and the `desert-sentinel-weekly` service account | Google Cloud console | Roles: Earth Engine Resource Viewer and Service Usage Consumer |
| OneSignal web app | onesignal.com | Its App ID is public. Its API key is not |
| Report form | Microsoft Forms | Asks for no name or phone number |

**If a key leaks:** delete it where it was made (Google Cloud: the service account's Keys tab; OneSignal: Settings → Keys & IDs). Make a new key and paste it into the GitHub secret. Then run the check once by hand to test it.

## 3. The weekly duty: every Wednesday, about 20 minutes

Each week one of the three team members is on duty, taking turns, with no end date.

1. After 06:23 UAE time, open **Actions → Weekly satellite check**. The newest run should have a green tick. If it is red, see section 5.
2. Open the live site. Within a few minutes of the run, the home page's **Last check** shows today's date.
3. On your own device, open the site once with `#inspector` at the end of the address, or switch on **Inspector view** at the bottom of the About page. It shows the checking buttons on that device only, and a bar on every page says that it is on.
4. On the alert map, sort the list by **Newest first**. Open each alert that says **Not checked yet**, and use its **Google Earth** link to look at the place in Google Earth's historical imagery.
5. Mark it **Real damage** and pick its type (Dumped waste, Digging or Vehicle tracks), or **False alarm** if nothing was damaged. The buttons say what is on the ground, not whether the AI was right. If the change is real but looks like permitted work, such as a power line or a road, also press **Probably permitted**. It then leaves the "Only places worth a visit" list.
6. When you're done, open **Inspector tools** in the list and press **Download team checks** and **Download AI training file**. Save them as `data/checks.json` and `data/training.geojson` and commit them. Every commit must come from a team member.
7. Open the site once with `#inspector-clear` on the same device, so it shows the published checks instead of its own copy. It goes back to the public view too.
8. Read any new reports in the team's Microsoft Form. If a report points at damage, check the place and mark the alert.

The next Wednesday's run learns from the new checks and labels every alert again.

## 4. Every month

- In the Google Cloud console, look at the Earth Engine project's compute use. Noncommercial projects get a monthly quota of compute at no cost.
- Check the number of devices signed up in OneSignal. When the README quotes a number, keep its date next to it.
- In the inspector view on **Past years**, check a few of the 217 past change sites. When you're done, press **Download accuracy table** and save it in `proof/`.

## 5. When something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| The run is red at **Check the Earth Engine key is there** | The `EE_SERVICE_ACCOUNT_KEY` secret is missing | Add it again (README, Automatic weekly check, step 2) |
| The run is red at **Run the satellite check**, with a sign-in or permission error | The key was deleted, or the service account lost a role | Make a new JSON key for `desert-sentinel-weekly`, check its two roles, replace the secret and run again |
| An Earth Engine quota message | The project used this month's no-cost compute | Wait for the monthly reset and use **Run workflow**, or make the zones smaller in `pipeline/config.json` |
| The run is green, but no notification arrived | `ONESIGNAL_API_KEY` is missing or wrong, or OneSignal could not be reached | The alerts are still saved. Fix the secret. To send the newest alert again, run `python notify/send_alerts.py --resend` on a laptop, with the two OneSignal values set as environment variables |
| The run is green with a warning, **"new places at once"** | More than 15 new alerts in one area: dust, rain or a bad image. No message was sent | Check those alerts on the map and publish the checks (section 3). Then use **Run workflow** with **Send the messages that were held back** ticked. False alarms and permitted works are left out |
| An alert shows two pictures instead of three | No clear image in the last 40 days, or Microsoft's service can't be reached | Nothing. It comes back by itself |
| **Last check** did not change | The run failed, or it already ran that day | Read the run's log, then use **Run workflow** |
| The site shows old data | The browser shows a copy it kept | Reload with a signal. The service worker always tries fresh files first |
| **Run workflow** is missing | You are not a collaborator, or not on the `main` branch | Ask the repository owner to add you |

GitHub emails the person who set up the workflow when a run fails.

## 6. Changing things

- **Watch zones, skip areas, time windows and thresholds:** `pipeline/config.json`. The website reads the same file to draw the zones and add up the km². A bigger zone uses more Earth Engine compute.
- **Text:** `assets/i18n.js`. Change English and Arabic together.
- **Report form link, WhatsApp number, OneSignal App ID, the government's phone number, where routes start and the day of the weekly check:** the settings at the top of `assets/app.js`.
- **Test before you commit:** in the repository folder run `python -m http.server`, then open http://localhost:8000.
- After a change to one of the five files `style.css`, `globe.js`, `hero.js`, `i18n.js` and `app.js` in `assets/`, raise the number after `?v=` for all five, in `index.html` and in `OneSignalSDKWorker.js` (for example `?v=25` to `?v=26`), so nobody gets a new page with an old script. If you change the lists of files in `OneSignalSDKWorker.js`, raise its cache name too (for example `desert-sentinel-v8` to `desert-sentinel-v9`).
- **Look:** the colours, fonts and sizes are at the top of `assets/style.css`. Pink means one thing on the whole site, "the ground changed here", so don't use it for anything else. The fonts and the map library are kept in `assets/fonts/` and `assets/leaflet/`, so nothing is loaded from another site for them.

The weekly check saves its results as a commit under a team member's name. These commits change only `data/alerts.geojson`, `notify/sent_alerts.json` and `notify/held_alerts.json`.

## 7. Handing it to a partner

A partner, such as an inspection team in Al Dhafra, can take it over in a day:

1. Fork or transfer this repository, and turn on GitHub Pages.
2. Register their own Google Cloud project for Earth Engine and put its ID in `pipeline/config.json`. Earth Engine is free for noncommercial use. A government team that uses it in its daily operations needs Earth Engine's paid plan ([Google's terms](https://earthengine.google.com/noncommercial)).
3. Create a service account key and the GitHub secrets (README, Automatic weekly check).
4. Create their own OneSignal web app, and put its App ID in `assets/app.js`.
5. Point `REPORT_FORM_URL` at their own form.
6. Keep checking alerts. The AI keeps learning from `data/training.geojson`, which already holds our team's checks.

## 8. Privacy rules

- Alerts need no name or phone number: people choose areas, and notifications use web push.
- Published checks (`data/checks.json`) hold only the place, the verdict and the type.
- Reports go only to the team's form, and are never published by themselves.
- Never put names, phone numbers, faces or number plates in this repository's proof files.
- An alert means "go and look". It is not proof that anyone broke a law.

## 9. Contact

Open an issue in this repository. The team: Robin Heera, Mohammed Nahyan Ashraf and Jeriah Daniel Stephenson.

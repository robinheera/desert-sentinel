# Desert Sentinel

**Finding new dumping, digging and vehicle damage in Al Dhafra's desert, from space.**

Built for the **Tatweer Hackathon, Edition 2, Track 1: Environment**.

⚖️ **For judges:** [JUDGES.md](JUDGES.md): how it works, how to run it, what is new and what is real, on one page

🌐 **Live site:** https://robinheera.github.io/desert-sentinel/

🎬 **Demo video:** https://youtu.be/EZWrs40wKlo

🎬 **The new version in one minute** (24 December, no sound): https://robinheera.github.io/desert-sentinel/docs/demo-24-december.mp4

🗺️ **Jump straight to the alert map:** https://robinheera.github.io/desert-sentinel/#map

🎥 **Tester video:** https://www.youtube.com/watch?v=85sOlbf6y2E (two testers on their own phones, recorded before the changes we made from their feedback)

📊 **Pitch deck (8 slides):** [PDF](pitch/desert-sentinel-pitch.pdf) · [PowerPoint](pitch/desert-sentinel-pitch.pptx)

🧭 **Handover guide:** [docs/HANDOVER.md](docs/HANDOVER.md): what runs where, the weekly duty and how to fix common problems

Numbers in this README are as of 16 December 2026, unless a line says otherwise. The map keeps updating every Wednesday, so newer alerts may appear, first with the AI's check until our team checks them. The check on 23 December found 5 more places, so the map now shows 63.

![The new Desert Sentinel. On a laptop, the home page opens on a real satellite picture of the desert around Madinat Zayed, with a pink ring around every place where the ground changed. On a phone, an alert is open: vehicle tracks, with the satellite pictures from before and after.](docs/new-look.jpg)

---

## Summary

Desert Sentinel compares free Sentinel-2 satellite images of chosen Al Dhafra zones and flags places in the open desert where the ground has changed sharply: new dumps, pits and vehicle track networks. Towns, farm plots and buildings are left out, because they change for normal reasons. A classifier, trained on the team's checks, sorts each change by type and drops new changes caused by moving sand. Inspectors then get an alert with the location, size and a before-and-after view. Residents can report damage, landowners can get alerts for their own area, and the website works in English and Arabic and can be installed on a phone as a web app.

---

## What we improved since 19 December

We went back through our own alerts the way an inspector would. Some real changes look like permitted work, such as a new power line. Overlapping alerts were counted twice in one total. And the map stopped at "here is damage", without helping anyone get there. So we changed this, and then gave the whole site a new design around the real satellite pictures.

The check itself kept working. On 23 December it added **5 new alerts**. We checked all 5 the next day: **4 are real damage**, on or next to a track and a digging site we already had on the map, and 1 is a false alarm. So all 63 alerts on the map are checked now, and 35 are real damage.

| What changed | Why it helps | See it |
|---|---|---|
| **A new look, built around the real pictures.** The home page opens from orbit down to the newest alert, on a real satellite picture with a pink ring around every place that changed. Pink now has one meaning on the whole site: the ground changed here. On phones the pages are one tap away, in a bar at the bottom like an app | People see what we do before they read a word | [Live site](https://robinheera.github.io/desert-sentinel/) |
| **An alert opens beside the map.** Its pictures, checks and next steps used to sit in a small box on top of the map. Now you see the place and its details at the same time, and two arrows go to the next or the last alert. Where pins lie close together, a tap opens the one closest to your finger | Easier to read and to tap, most of all on a phone | [An alert](https://robinheera.github.io/desert-sentinel/#map/23.67410,53.62998) |
| **A public view and an inspector view.** Everyone gets the simple public view. The extra buttons for checking alerts are switched on in *About*, and a bar on every page says so, with one button back to the public view. Before, a device could get stuck in inspector mode, because only one exact address turned it off | Each person sees only what they need | [About](https://robinheera.github.io/desert-sentinel/#about), then "Inspector view" |
| **The map shows the desert even without internet.** Our own satellite pictures of both areas are now part of the copy each device keeps, under the sharper map photos. The fonts and the map library now come from our own site too, so fewer other services have to work | It is needed most where the signal is weakest | [Alert map](https://robinheera.github.io/desert-sentinel/#map) in flight mode, after one visit |
| **A route for the day.** "Plan my route" puts the places worth a visit in a short order to drive, numbers them on the map and opens them in Google Maps | From a satellite alert to the car in two taps | [Alert map](https://robinheera.github.io/desert-sentinel/#map), then "Plan my route" |
| **How it looks now.** Next to before and after, each alert shows the latest clear satellite picture of that spot, with its date. The map also says when its sharp photo was taken | You see whether the damage is still there before anyone drives out | [An alert](https://robinheera.github.io/desert-sentinel/#map/23.70159,53.64924) |
| **Next steps on every alert.** Directions, the date of the next check and, where it still looks like damage, "Call 800555" with the words to say and the exact place | Nobody has to wonder what to do with an alert | [The same alert](https://robinheera.github.io/desert-sentinel/#map/23.70159,53.64924) |
| **Fewer, better phone messages.** One per area after a check, not one per alert. None for what the AI calls moving sand. If dust makes far too many places change at once, the message waits until our team has looked. And a message now goes out only once the map shows the alert | People keep their alerts on | [`notify/send_alerts.py`](notify/send_alerts.py) |
| **"Show me an example"** in the map's 3-step guide opens a real, checked alert | A first-time visitor gets it in seconds | [Alert map](https://robinheera.github.io/desert-sentinel/#map) |
| **A short list for inspectors.** One switch on the alert map, "Only places worth a visit", hides false alarms, moving sand and works that are probably permitted | An inspector's time goes to the places that need it | [Alert map](https://robinheera.github.io/desert-sentinel/#map) |
| **"Probably permitted".** Our team and inspectors can mark a real change as probably permitted. It becomes a purple diamond on the map and leaves the short list | A satellite sees that the ground changed, not who had a permit. Now the map can say so | [`#inspector`](https://robinheera.github.io/desert-sentinel/#inspector), then any alert |
| **Ready for a permit map.** In the inspector view, "Load a permit map" reads areas and routes from a GeoJSON or KML file, and the alerts inside them leave the short list. A shared one goes in [`data/permitted.geojson`](data/permitted.geojson), which is empty until an authority gives us its map | An authority can use its own permits from the first day | [`#inspector`](https://robinheera.github.io/desert-sentinel/#inspector) |
| **A correct total.** Ground under two overlapping alerts now counts once, so the 58 alerts of 16 December cover about 237,000 m², not 322,000 m² | The number is right, and anyone can check it | [Alert map](https://robinheera.github.io/desert-sentinel/#map) |
| **Opens on a weak signal, and straight on the alert.** We tested the whole site again at phone, tablet and laptop sizes and fixed what we found. After the first visit, everyone's device keeps a copy, not only the devices with notifications on. On a slow connection the app opens from that copy after about 3 seconds. An alert's link now opens right on the alert on laptops too | People need it out in the desert, where the signal can be weak | [An alert's link](https://robinheera.github.io/desert-sentinel/#map/23.70159,53.64924) |

---

## Changes since Milestone 3

At Milestone 3 on 15 December we had the working site and two outside testers, who rated its usefulness 3 out of 5. Since then:

| When | What changed | See it |
|---|---|---|
| 16 Dec | **The four changes our testers asked for:** before and after pictures that open large and flick between the two, a "Who it helps" section on the home page, the AI's own check on alerts our team hasn't checked yet, and a "Cleared now" report so we look again when waste is removed | [What we learned](proof/testers/README.md#what-we-learned) |
| 16 Dec | **It runs by itself.** The weekly check now runs on GitHub Actions every Wednesday at no cost: it finds new changes, sorts them, updates the map and sends alerts | [Weekly runs](https://github.com/robinheera/desert-sentinel/actions/workflows/weekly-check.yml) |
| 16 Dec | **Every alert checked.** We checked 32 more alerts in Google Earth, so all 58 on the map that day were checked (81 checks in all): 31 are real damage. The AI had labelled 29 of the 32 first and was right on 25 (86%) | [Proof](#proof), [`data/checks.json`](data/checks.json) |
| 16 Dec | **Easier to read.** Every number has a plain-words explanation, sizes are also given in football pitches, "confidence" is now called change strength, first-time visitors get a 3-step guide, and moving sand has its own colour on the map | [Live site](https://robinheera.github.io/desert-sentinel/) |
| 17 Dec | **Local partner.** Green Valley Bottled Drinking Water signed a letter: its drivers, who deliver in Madinat Zayed, will report dumping they see on their routes, and it will turn on alerts | [Partnership](partnership/README.md) |
| 18 Dec | **Partner in action.** Green Valley's owner told us he sent our alert link to his drivers, and 3 new alert sign-ups came in after that. Sign-ups are anonymous, so we can't confirm each one is a driver | [Partnership](partnership/README.md) |
| 18 Dec | **Second test round.** We showed both testers the new version, and both now rate its usefulness 4 out of 5, up from 3 | [Second round](proof/testers/README.md#second-round-18-december-after-our-changes) |
| 16–18 Dec | **More proof, and ready to hand over.** Photos of the same kinds of damage near Al Ain, the real fines for it, who runs it and what it costs, a handover guide, an 8-slide pitch deck and a demo video | [On the ground](#what-it-looks-like-on-the-ground), [Running it for real](#running-it-for-real), [handover guide](docs/HANDOVER.md), [deck](pitch/desert-sentinel-pitch.pdf), [demo video](https://youtu.be/EZWrs40wKlo) |
| 19 Dec | **Partner confirms in writing.** Green Valley's owner wrote that he shared Desert Sentinel in his drivers' group chat and asked drivers on the Al Dhafra routes to try it. About 10 replied, and he thinks 3 or 4 signed up after asking him how. No driver has found dumping to report yet | [His message](partnership/README.md#the-owners-confirmation-19-december) |
| 23 Dec | **We met our partner's drivers.** Green Valley's owner called us, and we went to their pickup station the same morning. We showed 4 drivers the whole app and how to use it, and 3 of them turned on alerts while we were there | [The visit, with photos](proof/green-valley-visit/README.md) |
| 23 Dec | **Third test round.** Three new people outside our team, who had travelled to Liwa for the festival, tried the live site on their own phones. They turned on alerts, gave it 4.3 out of 5 on average and told us nothing was confusing | [Third round](proof/testers/README.md#third-round-23-december-three-new-people) |
| 24 Dec | **The newest alerts, checked within a day.** The weekly check of 23 December added 5 alerts near Madinat Zayed. We checked all 5: 4 are real damage, on or next to a track and a digging site we already had on the map, and 1 is a false alarm | [Proof](#proof), [`data/checks.json`](data/checks.json) |

What we improved in the site after 19 December has [its own list](#what-we-improved-since-19-december).

---

## What's new

- **Free alerts for everyone, not only inspectors.** Landowners and residents choose an area and get a phone notification when the ground changes there. No app store, no phone number.
- **Built for bare desert.** It compares each place with the same weeks a year earlier, so season and dune shadows don't look like damage. It uses the Bare Soil Index and leaves out towns and farms.
- **It says what kind of damage.** An AI sorts every change into dumped waste, digging, vehicle tracks or moving sand, and drops new changes caused by moving sand.
- **It learns every week.** Our checks, helped by residents' reports, retrain the AI on each weekly run, and anyone can see our checks and the accuracy on the site.
- **Seven years of history.** A look-back finds new change sites in every year since 2019 (217 in our zones), so you can see which years and areas changed most.
- **Local eyes on the ground.** Green Valley's delivery drivers will report dumping they see on their routes around Madinat Zayed, adding ground reports to the satellite alerts.
- **Free and open.** It costs nothing to run, the code is open (MIT licence), and adding a new area is one setting.

---

## The problem

Al Dhafra's desert is being damaged by dumped construction and other waste, illegal digging, and vehicles driving into sensitive areas. Some of this damage can never be undone:

- A company in Al Dhafra was fined **Dh150,000** for repeatedly damaging **Al Barqa**, rare flat-topped desert hills formed over millions of years that cannot be restored once damaged ([Gulf News](https://gulfnews.com/uae/environment/abu-dhabi-fines-company-dh150000-for-repeatedly-damaging-rare-desert-formations-1.500706311)).
- The **"Al Dhafra Deserves"** campaign has targeted random dumping and damage to the landscape across the region ([Khaleej Times](https://www.khaleejtimes.com/uae/abu-dhabi/dispose-of-your-waste-properly-or-face-fines-of-up-to-dh100000-in-uae)).
- Abu Dhabi fines dumping building material waste in non-designated places **Dh10,000**, and construction or sewage waste **Dh100,000** ([Gulf News](https://gulfnews.com/amp/story/uae%2Fdh1000-to-dh100000-fines-in-abu-dhabi-for-littering-dumping-waste-authorities-warn-1.77899389)).

Today, damage is found through campaigns, inspection teams and chance sightings. **Al Dhafra is too large to patrol**, so damage is often found late, after it can't be undone, or not at all.

### Why it fits Track 1: Environment

Track 1 asks for ways to protect Al Dhafra's water and nature, and spotting pollution early and alerting people is one of the track's own ideas. Desert Sentinel does exactly that for the open desert: it spots dumping, digging and vehicle damage early and alerts the people who can act.

**It is happening now, in our two zones:** 35 of the 63 alerts on our map are real damage, and our look-back found new change sites in every year since 2020, from 16 to 40 a year.

**People in Al Dhafra say so too:**
- A civil engineer working on a project in Al Dhafra: "Because desert areas are so vast, unauthorized digging and sand removal can easily go unnoticed without consistent monitoring."
- Green Valley, which delivers drinking water in Madinat Zayed, wrote that "a clean desert matters to all of us" ([their letter](partnership/Green-Valley-letter.pdf)). On 18 December its owner also told us in person that their drivers use the roads around Madinat Zayed regularly, so these alerts would help them find out early about new dumping on their routes, warn their drivers about it, and do their part to keep the desert clean for the communities they serve.

### What it looks like on the ground

Our team photographed the same kinds of damage in the desert near Al Ain. These places are outside our watch zones, so they are not alerts on the map, but they show what the satellites look for:

| Dumped construction waste | Vehicle tracks churning the sand | Tracks, and gravel dumped on the dunes |
|---|---|---|
| ![Concrete blocks, broken pallets and rubble dumped on the sand, near Al Ain](proof/ground/dumped-waste-al-ain.jpg) | ![Dozens of tyre tracks churning a strip of desert, near Al Ain](proof/ground/vehicle-tracks-al-ain.jpg) | ![Dunes scarred by tyre tracks, with a pile of pale gravel dumped on them, near Al Ain](proof/ground/tracks-and-gravel-al-ain.jpg) |

## Who it's for

| User | What they get | How they use it |
|---|---|---|
| **Government inspectors and municipality teams** | A short list of places where the ground changed, with location, size and before/after images, so patrols go where damage is happening | After each Wednesday check, open the map, turn on "Only places worth a visit", press "Plan my route" and drive |
| **Farm and landowners** | Free phone notifications when something changes on or near their land | Choose their area once under Get alerts; a notification opens that alert's before and after pictures |
| **Residents and desert visitors** | A simple way to pin damage on a map and send it to the team | Pin damage and send a report in under 30 seconds, or tap Cleared now when it has gone |
| **Delivery drivers** (Green Valley, Madinat Zayed) | A quick way to report dumping they pass on their routes | Report from the road once safely parked, and get alerts for the areas they cover |

---

## Features

| Feature | Where | Status |
|---|---|---|
| Satellite change detection (Sentinel-2, brightness + Bare Soil Index), towns, farms and buildings left out | `earth-engine/change_detection.js` | ✅ run on real images |
| AI classifier: dumped waste / digging / vehicle tracks / moving sand | `pipeline/run_detection.py`, `data/training.geojson` | ✅ trained again in every run on the team's checks (81 examples in the run of 23 Dec, 85 from the next one), at most 10 pixels from each so big alerts don't outweigh small ones. After the 23 Dec run, the AI's types for the 63 alerts on the map are 22 vehicle tracks, 7 digging, 5 dumped waste and 29 natural sand (our own checks find 35 of them real). **Tested on 29 alerts the team checked only after the AI had labelled them: right on 25 (86%)** |
| One-command automatic pipeline (detect → classify → add new alerts, then notify) | `pipeline/run_detection.py`, `notify/send_alerts.py` | ✅ second run done (25 new alerts, towns and farm belt left out). Notify is on (first alert sent 10 December). Classify is on: each run gives every alert a type |
| Weekly automatic check on GitHub, so nobody has to run it | `.github/workflows/weekly-check.yml` | ✅ running: its first run, on 15 Dec, updated the map by itself. It runs every Wednesday (see [Automatic weekly check](#automatic-weekly-check)) |
| Look-back to 2019 (new change sites per year) | `pipeline/lookback.py` | ✅ run on real images |
| Home page: from orbit down to the newest alert on a real satellite picture, with a ring on every place that changed, the km² watched, the last satellite check, what we found, and who it helps (inspectors, landowners, residents) | `#home` | ✅ |
| Alert map with watch-zone outlines (skipped areas in grey), and buttons for the area and the kind of alert: confirmed, not checked yet, probably permitted, moving sand or false alarm. An alert opens beside the map, with the satellite images from before and after side by side and a ring around the change. Tapping them opens them large, flicking between before and after, or showing either one. The map can also compare them with a slider, or flick between them so anything that changed blinks | `#map` | ✅ |
| Alert list, each with its own picture: sort by most important, change strength, newest, largest or **nearest to you**, and download it as a spreadsheet (CSV) with map links for inspectors | `#map` | ✅ |
| "Only places worth a visit": an inspector's short list, without false alarms, moving sand and probably permitted works | `#map` | ✅ |
| "Plan my route": the places worth a visit as numbered stops in a short order to drive, one trip per area, each with a Google Maps link. Alerts less than 500 m apart are one stop. The lines on the map show the order, and Google Maps finds the roads | `#map` | ✅ |
| The latest clear Sentinel-2 picture of every alert, with its date, next to before and after. It is looked up live, so it is newer than our own images | an alert on `#map` | ✅ |
| Next steps on every alert: directions, the next check's date and, for places that still look like damage, the Abu Dhabi Government's number 800555 with the words to say | an alert on `#map` | ✅ |
| Inspector view with the checking buttons (Real damage / False alarm / Probably permitted) and accuracy calculated live. Everyone else has the public view, with the team's checks but without the buttons. A bar on every page shows when the inspector view is on, with one button back | `#about` or `#inspector` | ✅ |
| Share button, Google Maps directions and a direct link for every alert (the address bar shows it while the alert is open) | `#map/<lat>,<lng>` | ✅ |
| Resident damage reports pinned on a map. The form button also copies the report, so people only paste it | `#report` | ✅ on: reports go to the team's Microsoft Form (tested 10 December) |
| AI check and ground reports: an alert the team hasn't checked shows the AI's own check (for example *AI check: Digging*), learned from the team's checks. Anyone who has been there taps what they saw (dumped waste, digging, vehicle tracks, no damage, or cleared now), and on confirmed damage they can report that it has been cleared. The report goes to the team with a link to the alert. The map only changes after the team checks it. Once the team has checked an alert, it shows both checks and whether the team agreed with the AI | an alert on `#map` → `#report` | ✅ |
| Free phone notifications by area (no phone numbers collected) | `#alerts`, `notify/send_alerts.py` | ✅ on: first alert reached a team phone on 10 December. 11 devices had signed up by 16 December, counting our own and our testers' test phones |
| English / Arabic with one button (choice remembered) | all pages | ✅ |
| Plain words for the people it is for: every number has a one-line explanation (areas also in football pitches), a 3-step guide on the first visit to the map, and install steps with the buttons drawn (on an iPhone they show straight away) | all pages | ✅ |
| Light and dark mode, a skip link for keyboard users, clear messages when there's no signal, and link previews when the site is shared (WhatsApp and others) | all pages | ✅ |
| Installs on a phone as an app, with shortcuts to the map, reports and alerts. Opens with no signal: the site, its latest alerts and our satellite pictures of both areas are kept on the phone | `manifest.webmanifest`, `OneSignalSDKWorker.js` | ✅ |

---

## How it works

1. **Compare.** Earth Engine builds cloud-free "before" and "after" Sentinel-2 images of each watch zone (by default, the last 45 days against the same 45 days a year earlier, so the sun angle and season match and dune shadows don't show up as change).
2. **Find changes.** It measures the change in brightness and in the Bare Soil Index and keeps patches of at least 8 pixels (about 800 m²). It skips farms, trees and buildings, because those change for normal reasons, using plant cover from the images and the ESA WorldCover and Dynamic World land maps. It also leaves out the towns, the farm belt and a desert camp (the skip areas in `pipeline/config.json`, grey on the map): 305 of the 338 earlier alerts were inside them, mostly new houses and farm work.
3. **Classify.** A random forest, trained on the alerts the team has checked, decides whether each patch is **dumped waste**, **digging**, **vehicle tracks** or only **moving sand** (shown as Natural sand on the map). Each checked alert gives it at most 10 pixels, so one big alert can't outweigh many small ones. New patches it calls moving sand are dropped. Alerts already on the map keep their place and show the type it gives them, so a checked alert never disappears.
4. **Publish.** Only new alerts are added to `data/alerts.geojson`, each with the date it was first seen. The website shows them on the map right away.
5. **Notify.** Once the website shows the new alerts, each area with new alerts gets one free web-push notification, sent only to people who chose that area. It says how many new places there are, and tapping it opens the map at the strongest one. Changes the AI calls moving sand send no message. If more than 15 new places turn up in one area at once, it is probably dust, rain or a bad image, so that message waits until the team has looked.
6. **Check and improve.** Inspectors mark alerts Real damage or False alarm. People who have been to an unchecked alert can also report what is there, and the team uses those reports when it checks. The checks give the published accuracy figure and become new training data for the classifier.

### It keeps working after the hackathon

The AI does the first check of every alert, so the map stays useful even when the team has no time to check. People only make it better:

1. **The AI checks every alert, every week.** GitHub runs the satellite check by itself every Wednesday (see [Automatic weekly check](#automatic-weekly-check)), and anyone can also run it by hand. Each run trains the classifier again on all of the team's checks so far, then gives every alert a type. On the map, an alert the team hasn't checked shows that type as the AI's check, for example *AI check: Digging*.
2. **People correct it when they can.** When the team has time, inspectors mark alerts Real damage or False alarm and fix the type where the AI was wrong. Anyone who has been there can report what they saw, including that damage has been cleared.
3. **The AI learns from the corrections.** The team downloads its checks as the training file (see [Train the classifier](#4-train-the-classifier)). The next run learns from them and checks every alert again.
4. **Our team keeps it going.** After the hackathon we take turns looking after it, with no end date: checking that each weekly run worked, checking new alerts in Google Earth and publishing the checks. The [handover guide](docs/HANDOVER.md) has the weekly duty step by step, the accounts and keys (names only, never the keys) and fixes for common problems.

The loop needs no paid service (see [Testable claims](#testable-claims)) and nobody has to remember to run it.

---

## Demo flow for judges

1. **Home** (`#home`): the picture goes from orbit down to the newest alert, with a ring on every place that changed. Beside it are the km² being watched and the date of the last satellite check.
2. **Alert map** (`#map`): open any alert. Beside the map it shows the **before and after** satellite images, with a ring around what changed. Tap them to see them large, **flicking** back and forth so the change blinks; *Compare on the map* does it on the map itself, with a slider or flicker. **Latest** is the newest clear satellite picture of that spot. *Directions* opens the way there in Google Maps, *Call 800555* shows who to call and what to say, and the Google Earth link shows sharper older imagery of the same spot. Under the pictures are the team's check, the AI's own check and whether they agree. Sort the list by **Nearest to me** to see what is close to you. Then press **Plan my route**: the places worth a visit become numbered stops, with a Google Maps link for each area.
3. **Past years**: switch the map to *Past years* to see new change sites every year since 2019.
4. **Checks** (inspectors and the team): open https://robinheera.github.io/desert-sentinel/#inspector, or switch on *Inspector view* at the bottom of the About page. The Real damage / False alarm buttons and the team's tools then show on that device. Mark an alert and the accuracy updates at once. Everyone else has the public view, with the team's published checks (`data/checks.json`) but without the buttons. *Back to public view*, in the bar on every page, hides them again. `#inspector-clear` makes that device forget its own checks once they are published.
5. **Report** (`#report`): pin a piece of damage on the map and send it. Or open a confirmed alert and tap **Cleared now** if the damage has gone: the report opens with the alert already filled in.
6. **Get alerts** (`#alerts`): choose an area and turn on notifications.
7. Press the language button to switch the whole site to **Arabic**.

---

## Testable claims

- **It finds damage at truckload scale.** Any new change of about 800 m² or more (8 Sentinel-2 pixels) in the open desert of a watch zone becomes an alert.
- **Every alert explains itself.** Each one has a location, size, the dates of the images compared and a before/after view. It also shows the AI's type and, once checked, the team's.
- **Anyone can check the accuracy.** The team's checks are published in `data/checks.json` and shown on the website.
- **It costs nothing to run.** Sentinel-2 data, Earth Engine (non-commercial use), GitHub Pages and OneSignal's web push are all free.
- **No app store or phone number is needed.** The site installs from the browser and notifications go out by web push.
- **It works in other areas too.** Add a zone to `pipeline/config.json` and it shows up on the map with its km².

---

## Proof

| What | Result | File |
|---|---|---|
| Area watched | **224 km²** of open desert across **2** zones (towns and farm belt left out) | `pipeline/config.json` |
| Detection runs | Earth Engine: 278 → 264 → 263 changes as farms and buildings were filtered out. Most of the rest were new houses and farm edges, so the towns and farm belt are now left out | `proof/detection-runs.md` |
| Alerts on the map | **63** in the open desert: 33 kept from earlier runs, 25 new from the pipeline's second run on 10 December and 5 new from the weekly check of 23 December. The 305 earlier alerts inside the towns and farm belt were removed | `data/alerts.geojson` |
| Before and after images of 3 clear sites | Done | `proof/sites/` |
| Alerts checked against Google Earth historical imagery | **49 of 50** alerts chosen in advance by a fixed rule were checked: **23 were real damage (47%)** (11 vehicle tracks, 7 dumped waste, 5 digging) and 26 were false alarms. A second team member re-checked 10 of them and agreed on all 9 that could be compared | `proof/alert-check-plan.md`, `proof/desert_sentinel_accuracy.csv` |
| More checks by the team, 16 December | **32 more** alerts checked in Google Earth's historical imagery, so **all 58 alerts on the map that day were checked** (81 checks in all): 31 of the 58 are real damage. The AI had labelled 29 of the 32 before they were checked and was **right on 25 (86%)**: 13 of its 14 damage calls were real damage, and 12 of its 15 moving-sand calls were moving sand (the other 3 were vehicle tracks). A second team member went through the 32 as well and agreed with all of them (no file was kept of that second check) | `data/checks.json`, `data/training.geojson` |
| The 5 new alerts of 23 December, checked on 24 December | **4 are real damage and 1 is a false alarm**, so **all 63 alerts on the map are checked** (86 checks in all): **35 of the 63 are real damage (56%)**. The 4 real ones lie on or next to a track and a digging site that were already on the map. The AI had called all 5 damage, so it was wrong about 1, and it called 3 of the digging alerts vehicle tracks. It had already learned from the sites next to those 4, so we don't add these 5 to its test in the line above | `data/checks.json`, `data/training.geojson` |
| New change sites found since 2019 | **217** change sites (2020: 38, 2021: 38, 2022: 34, 2023: 16, 2024: 25, 2025: 26, 2026: 40), down from 1,263 with the towns and farm belt left out. Not yet checked | `data/history_summary.csv` |
| Testers from outside our team (with consent, no names) | **Five people.** The first two: someone who grew up in Al Dhafra, whose father owns a garage in Madinat Zayed, and a civil engineer working on a project in Al Dhafra. Both sent a test report and turned on alerts, and the engineer tried the app on a video call with us. The video shows the site before the changes we made from their feedback. We showed both testers the new version on 18 December, and both now rate its usefulness **4 out of 5**, up from 3 on 15 December. On 23 December three new people, who had travelled to Liwa for the festival, tried the live site and gave it **4.3 out of 5** on average | `proof/testers/`, [test video](https://www.youtube.com/watch?v=85sOlbf6y2E) |
| Live alert from a fresh satellite image, received as a notification | Done: an alert from the 10 December run reached a team phone and opened the map | `proof/alerts/` |
| Devices signed up for alerts | **11** on 18 December (OneSignal's count). On 16 December the 11 were our own and our testers' phones. Since then 3 of those turned alerts off, and 3 new sign-ups came after Green Valley's owner told us he had sent our link to his drivers on 18 December. On 23 December 3 of Green Valley's drivers turned on alerts while we were with them, and so did our three new testers, when we asked them to | OneSignal dashboard |
| Partner letters or emails | **Done:** Green Valley Bottled Drinking Water, which delivers in Madinat Zayed and Habshan, signed a letter on 17 December 2026: its drivers will report dumping they see on their routes through the Report damage page, and it will turn on alerts for its areas. On 18 December its owner told us he had sent our alert link to his drivers, and 3 new alert sign-ups followed. On 19 December he confirmed this in writing. On 23 December we met 4 of his drivers, and 3 turned on alerts while we were there | [`partnership/Green-Valley-letter.pdf`](partnership/Green-Valley-letter.pdf), [his message](partnership/README.md#the-owners-confirmation-19-december), [our visit](proof/green-valley-visit/README.md) |

`data/checks.json` holds the same checks shown live on the website's home page and map.

---

## Existing solutions and how ours is different

| Today's option | What it does well | What it misses |
|---|---|---|
| **Inspection patrols and awareness campaigns** (Tadweer, municipality) | Enforcement, education, local knowledge | Al Dhafra is too big to patrol, so damage is found late or never |
| **Google Earth historical imagery** | Free, detailed | Someone has to look manually, there are no alerts, and updates are irregular |
| **Global Forest Watch alerts** | Free, automatic satellite alerts | Made for forest loss. Bare desert changes like dumps and pits aren't covered |
| **Commercial satellite monitoring** (e.g. Planet, Maxar) | Very sharp, frequent images | Paid, and the data still has to be analysed by someone |
| **Free satellite viewers** (e.g. Copernicus Browser) | Free, recent Sentinel-2 images | You have to know where to look and compare by eye: no alerts and no damage types |
| **Reporting to the municipality by phone** | Goes straight to the people who act | Only covers damage someone happens to see, and callers can't show before and after images |
| **Desert Sentinel** | **Free, built for the desert** (Bare Soil Index, sand filter, farm/town mask), sorts changes by type, sends alerts to inspectors **and** landowners, plans the inspector's route, takes resident reports, works in English and Arabic | Limited to what 10 m pixels can see (see Limits) |

---

## Running it for real

| | |
|---|---|
| **Who runs it** | Our team, taking turns: about 20 minutes every Wednesday to check that the weekly run worked and to check new alerts (see the [handover guide](docs/HANDOVER.md)). A municipality or Tadweer team can take it over with the same guide |
| **What it costs** | AED 0 a month today: free Sentinel-2 images, Earth Engine's free monthly quota for noncommercial projects, GitHub Actions and Pages, and OneSignal's free web push. A government team running it as part of daily operations would need Earth Engine's paid plan ([Google's terms](https://earthengine.google.com/noncommercial)) |
| **Who benefits** | Inspectors: 63 alerts to look at instead of 224 km² of desert, 35 of them worth a visit. Landowners and residents: free alerts for their area, and a report that takes under 30 seconds. Green Valley's drivers report from their routes around Madinat Zayed |
| **Growing it** | Adding a zone is one setting in `pipeline/config.json`, at no extra cost within the free quota |

## Limits

- Sentinel-2 pixels are about 10 m across, so it finds truckload dumps, pits and track networks, not single bottles or bags.
- Moving sand can look like change. The classifier and inspector feedback reduce these false alarms, but don't remove all of them.
- The towns and the farm belt are not watched, so damage inside them isn't flagged.
- Clouds and dust can delay a fresh image of a zone.
- Accuracy depends on how many alerts the team has labelled. Our figure (47% real damage) comes from 49 alerts checked by one team member in Google Earth, not on the ground. A second team member re-checked 10 and agreed on all 9 that could be compared. The 32 more checked on 16 December and the 5 on 24 December were also checked on pictures taken from above, not on the ground.
- An alert means "go and look", not proof of a violation. An inspector still has to confirm it on the ground.

## Privacy

- No phone numbers and no SMS. Notifications use web push, and people only choose areas.
- Published checks (`data/checks.json`) contain only the alert's location, verdict and type, with no names.
- Damage reports go only to the team's own Microsoft Form, which asks for no name or phone number. They are never published on the map automatically.
- Tester videos are recorded only with consent, and no names are shown.
- To show the latest picture and the photo's date, the site asks Microsoft's Planetary Computer and Esri about the place on the map. It sends no name and no location of the visitor.

## Scalability and next steps

- **More areas:** add zones in `pipeline/config.json` for other parts of Al Dhafra or other emirates. No code changes needed.
- **Radar images:** add Sentinel-1 radar, which sees through cloud and dust and helps tell moving sand apart from real damage.
- **Partner hand-off:** send confirmed alerts directly into municipality or Tadweer inspection workflows.
- **Protected sites first:** set tighter thresholds around sensitive landmarks such as Al Barqa.

---

## Tech stack

- **Satellite data:** Copernicus Sentinel-2, ESA WorldCover, Dynamic World
- **Processing:** Google Earth Engine (JavaScript editor + Python API)
- **AI:** random forest classifier trained on the team's labelled alerts
- **Website:** static HTML/CSS/JavaScript on GitHub Pages, installable web app with a service worker for offline use
- **Notifications:** OneSignal free web push
- **Before/after imagery:** the team's Sentinel-2 zone images (made in Earth Engine), Sentinel-2 cloudless by EOX, Esri World Imagery
- **Latest pictures:** Copernicus Sentinel-2 through Microsoft's Planetary Computer, free and without a key

---

## How to run it

### 1. Website

1. Turn on GitHub Pages for this repo (**Settings → Pages →** deploy from the `main` branch, root folder). The site appears at `https://robinheera.github.io/desert-sentinel/`.
2. The settings are at the top of `assets/app.js`: the report form link and an optional team WhatsApp number (for the Report page), and the OneSignal App ID (for alerts). The form link and the App ID are already filled in. If a setting is empty, the site tells visitors that the feature is coming soon.
3. All English and Arabic text is in `assets/i18n.js`.

Pages: `#home`, `#map`, `#report`, `#alerts`, `#how`, `#about`. A link like `#map/23.67120,53.65520` opens the map at the alert at that latitude and longitude. `#inspector` turns on the inspector view on that device, and `#public` (or `#inspector-off`) goes back to the public view. `#inspector-clear` also forgets that device's own checks. In the inspector view the map also has **Load alerts file** to open any GeoJSON file.

### 2. Automatic pipeline (recommended)

```bash
pip install -r requirements.txt
earthengine authenticate
# put your Google Cloud project ID (registered for Earth Engine) in pipeline/config.json
python pipeline/run_detection.py
git add data/alerts.geojson && git commit -m "New alerts" && git push
```

Zones, skip areas, time windows and thresholds are in `pipeline/config.json`. The website reads the same file to draw the watch zones and skip areas and to add up the km² watched.

### Automatic weekly check

GitHub runs the pipeline every Wednesday (`.github/workflows/weekly-check.yml`), so new alerts, the AI's types and notifications keep coming without anyone running a command. It then saves the new alerts in this repository, which updates the website, waits until the website shows them and sends the notifications. One-time setup, about 30 minutes:

1. **A Google Cloud key for Earth Engine.** In the [Google Cloud console](https://console.cloud.google.com/), open the project named in `pipeline/config.json`. Go to *IAM & Admin → Service Accounts → Create service account*, name it `desert-sentinel-weekly`, and give it two roles: **Earth Engine Resource Viewer** and **Service Usage Consumer**. Open the new account, then *Keys → Add key → Create new key → JSON*. A key file downloads.
2. **Two GitHub secrets.** In this repository: *Settings → Secrets and variables → Actions → New repository secret*:
   - `EE_SERVICE_ACCOUNT_KEY`: the whole content of the key file. Then delete the file from your computer.
   - `ONESIGNAL_API_KEY`: the OneSignal App API key, for notifications. Without it the check still runs, just without notifications.
3. **Optional, under the Variables tab:** `COMMIT_NAME` and `COMMIT_EMAIL`, a team member's name and GitHub email, so the weekly saves are listed under that team member instead of "github-actions[bot]".
4. **Test it:** *Actions → Weekly satellite check → Run workflow*. Switch notifications off for a test. When the run shows a green tick, the website's "Last check" date shows today within a few minutes.

If a run fails, GitHub emails the person who set it up. Keys never go in the repository: they live only in GitHub's encrypted secrets.

Each run saves its results as a commit under a team member's name, so these commits keep appearing after the hackathon. They change only `data/alerts.geojson`, `notify/sent_alerts.json` and `notify/held_alerts.json`.

**If a run says "new places at once":** an area had more than 15 new alerts, so its message was held back (`max_new_alerts_to_send` in `pipeline/config.json`). Look at those alerts on the map in the inspector view and publish your checks (step 5 below). Then press *Run workflow* with *Send the messages that were held back* ticked. False alarms and permitted works are left out.

### 3. Earth Engine script (manual alternative)

1. Sign in at https://code.earthengine.google.com (free for non-commercial use).
2. Paste `earth-engine/change_detection.js` into a new script and press **Run**.
3. Adjust the watch zones, skip areas and thresholds at the top of the script.
4. In the **Tasks** tab, run the alerts export, then download `alerts.geojson` from Google Drive into `data/`.
5. Optional: section 9 prints before/after images for each zone and the text for `data/overlays.json`, which powers each alert's before/after pictures, the picture under the map and the compare slider. PNG or WebP images both work. Section 6 can also make training labels.

### 4. Train the classifier

1. Open the alert map in the inspector view (`#inspector`), on latest alerts or *Past years*. For each alert, use Google Earth's historical imagery to decide what it is.
2. Mark it **Real damage** and pick its type (Dumped waste, Digging, Vehicle tracks), or mark it **False alarm** if there is no damage. These buttons say what is on the ground, not whether the AI was right. Label at least two types. 20 or more of each works best.
3. Press **Download AI training file** and save it as `data/training.geojson`. Each label keeps the dates it was made in, so the classifier measures it in the right satellite images.
4. Run the pipeline or the look-back again. It prints how many training pixels each type has, then classifies the alerts.

### 5. Publish the team's checks

Checks are first saved only on the device that made them. To show them to everyone, press **Download team checks** on the alert map in the inspector view (under *Inspector tools*), save the file as `data/checks.json` and commit it. The home page and map then show the checked alerts and the accuracy on any device. Then open the site with `#inspector-clear` on the device that made the checks, so it shows the published checks instead of its own copy.

### 6. Look back to 2019

```bash
python pipeline/lookback.py
git add data/history.geojson data/history_summary.csv && git commit -m "Look-back results" && git push
```

This compares January–March of every year with the year before. On the map, choose **Past years** to see every past change site, a bar per year and a year filter. Check alerts in the inspector view, then press **Download accuracy table** and save it in `proof/`. Settings are under `"lookback"` in `pipeline/config.json`.

### 7. Free app notifications (OneSignal)

1. Make a free account at https://onesignal.com and create a **Web** app. Site URL: `https://robinheera.github.io`. Choose the custom code setup.
2. Put the App ID in `assets/app.js` (`ONESIGNAL_APP_ID`) and your website address in `pipeline/config.json` (`website_url`).
3. `OneSignalSDKWorker.js` is already in the repo root. Because the site lives in `/desert-sentinel/`, set the worker path and scope to `/desert-sentinel/` in OneSignal's advanced settings if it asks.
4. Copy the App API key from **Settings → Keys & IDs**. **Never commit it.**

```bash
export ONESIGNAL_APP_ID=your_app_id
export ONESIGNAL_API_KEY=your_app_api_key
python notify/send_alerts.py --dry-run      # preview
python notify/send_alerts.py                # send new alerts, one message per area
python notify/send_alerts.py --held         # send the messages the dust check held back
python notify/send_alerts.py --first-send   # first time only: send the newest alert, mark older ones as sent
python notify/send_alerts.py --resend       # send the newest alert again, for a recording or a demo
```

The thank-you message a phone gets when alerts are turned on is `push.welcome` in `assets/i18n.js`.

On iPhone, notifications only work after the app is added to the home screen (iOS 16.4 or later) and opened from there. The Get alerts page explains this in both languages.

---

## Repository structure

```
JUDGES.md                          one page for judges: how it works, how to run it, what is new and what is real
index.html                         website: home, alert map, report, get alerts, how it works, about
manifest.webmanifest, icons/       lets phones install the website as an app; icons/share.png is the link preview
OneSignalSDKWorker.js              notifications + offline copy of the app, its alerts and our satellite pictures

assets/
  app.js                           page switching, language, map, report form (settings at the top)
  i18n.js                          all English and Arabic text
  style.css                        website design
  hero.js                          the home page's opening picture, from orbit down to the newest alert
  globe.js                         the globe in it (land outlines: Natural Earth, public domain)
  liwa.webp                        our Sentinel-2 picture of the Liwa edge, used as a background
  fonts/, leaflet/                 the fonts and the map library, with their licences

earth-engine/
  change_detection.js              satellite change detection, labelling and export

.github/workflows/
  weekly-check.yml                 runs the pipeline every week on GitHub and saves the new alerts

pipeline/
  run_detection.py                 one-command detection, classification and alerts
  lookback.py                      year-by-year look-back to 2019
  config.json                      zones, skip areas, time windows, thresholds, look-back settings

notify/
  send_alerts.py                   free app notifications for new alerts

data/
  alerts.geojson                   current alerts
  overlays.json, *.webp            before/after zone images (alert pictures and compare slider)
  training.geojson                 labelled alerts for the classifier (added after our checks)
  checks.json                      the team's published checks
  history.geojson                  past change sites from the look-back
  history_summary.csv              sites and area per year and zone

proof/                             detection runs, run log, check plan, screenshot, site images, first alert video, accuracy table, testers' feedback (`proof/testers/`), our visit to Green Valley's drivers (`proof/green-valley-visit/`), ground photos near Al Ain (`proof/ground/`)
partnership/                       letters or emails from Al Dhafra partners
docs/HANDOVER.md                   handover guide: what runs where, the weekly duty, fixes
docs/*.png, docs/*.jpg             pictures for this page and the judges' page
docs/demo-24-december.mp4          the new version in one minute
pitch/                             pitch deck (PDF and PowerPoint)
```

---

## AI tools used

- **Claude** (Anthropic): planning, research, code drafting, and drafting the README, the pitch deck, the handover guide and the judges' guide. Every commit was made by a team member.
- The site's own AI, which labels each alert, is a random forest classifier in Google Earth Engine, trained on our team's checks (see [How it works](#how-it-works)).

## Credits

- Contains modified **Copernicus Sentinel** data.
- Before/after pictures and compare slider: the team's **Copernicus Sentinel-2** zone images, **Sentinel-2 cloudless** yearly maps by EOX IT Services GmbH (https://s2maps.eu) and **Esri World Imagery**. Credits show on the map.
- Latest pictures: **Copernicus Sentinel-2**, served by **Microsoft's Planetary Computer**.
- Land cover masks: **ESA WorldCover** 2021 (ESA, CC BY 4.0) and **Dynamic World** (Google and World Resources Institute, CC BY 4.0).
- Globe land outlines: **Natural Earth** (public domain).
- Map library: **Leaflet** (BSD 2-Clause). Fonts: **Readex Pro**, **IBM Plex Sans** and **IBM Plex Sans Arabic** (SIL Open Font License). Icons: **Phosphor** (MIT). Their licence files are in `assets/`.

## Team

Consists of three members:
1. Robin Heera
2. Mohammed Nahyan Ashraf
3. Jeriah Daniel Stephenson

## License

MIT License, see `LICENSE`. Built for the Tatweer Hackathon, Edition 2.

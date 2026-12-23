Data for the website. The empty files here are starters, so the site loads cleanly before the first run.

- alerts.geojson: latest alerts. Written by pipeline/run_detection.py, or exported from the Earth Engine script. The pipeline also writes last_check, the date of its last run, so the website can show when the desert was last checked even when nothing new was found.
- history.geojson and history_summary.csv: past change sites since 2019. Written by pipeline/lookback.py.
- training.geojson: labelled alerts for the AI. Download it from the alert map ("Download AI training file").
- checks.json: the team's checks (Real or False alarm, and the type). Download it from the alert map ("Download team checks") and replace this file, so everyone who opens the website, including the judges, sees the checked alerts and the accuracy.
  A Real check can also carry "permitted": true, for works that are probably allowed, such as a new power line.
- permitted.geojson: the shared permit map. Areas (Polygon) or routes (LineString) where work is allowed, each with a name. Alerts inside an area, or within 60 m of a route (or the route's own buffer_m), show as probably permitted and leave the "Only places worth a visit" list. It is empty until an authority gives us its map.
- overlays.json: optional before/after zone images for the compare slider (section 9 of the Earth Engine script).

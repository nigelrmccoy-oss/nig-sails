# Nig-Sails v0.1 cloud progress

Branch: `cursor/nig-sails-v01-1edd` (do not commit or push `main`). No pull request.

A local queue can continue from the first step marked not done. Each step's allowed files are in `queue/v01/`. Run `npm test` and `npm run build` after a step, commit that step alone, update this file, and push the branch.

Overpass: use `overpass-api.de`, `overpass.kumi.systems`, or `overpass.private.coffee` only. Do not use `maps.mail.ru` or any other Russian mirror. Do not use `http://127.0.0.1:12346` for a global bbox. Do not commit API keys.

## Steps

| Step | Status | Notes |
| --- | --- | --- |
| 01 `01-cesium-gebco-wms.md` | done | `GEBCO_LATEST` confirmed. Footer note if the WMS errors. |
| 02 `02-cache-options-ui.md` | done | Clear reads `0 B of 16 GB`. AIS hint points at `~/.config/nig-sails/aisstream.env`. |
| 03a `03a-emodnet-bathy.md` | done | Layer `emodnet:mean_multicolour` (European extent). Off by default. |
| 03b `03b-noaa-bathy.md` | done | `noaaBathyWms()` → NCEI `CRM_mosaic` WMS. Not wired in `main.ts` (that file was out of scope). |
| 04a `04a-ports-wpi.md` | done | `--go` wrote 160 NGA harbor-size L ports via the HDX public-domain shapefile. `msi.nga.mil` was HTTP 503. |
| 04b `04b-lights-buoys.md` | done | 73 OSM `man_made=lighthouse` nodes merged with the two fixture lights (75 total). Sample bboxes only. `maps.mail.ru` removed from mirror list. |
| 05a `05a-density-worldbank.md` | done | CC BY 4.0. Metadata only. `shipdensity_global.zip` is ~535 MB and is not in git. No XYZ template. |
| 05b `05b-emodnet-vessel-density.md` | done | `vesselDensityWms()` layer `vesseldensity_allavg`, off by default. ESTIMATE lanes unchanged. |
| 06a `06a-borders-natural-earth.md` | done | 110m Natural Earth, 177 countries, `name` + `iso_a3`. Also `src/geojson.d.ts` and a Vite transform so `.geojson` imports build. Not yet drawn (06b). |
| 06b `06b-eez-marine-regions.md` | done | WMS layer `eez` (off by default). Borders draw when the GeoJSON has features. No global EEZ polygons in git. Not legal advice. |
| 07a `07a-wrecks-wikidata.md` | done | SPARQL added 38 shipwrecks. Curated 21 kept, including Titanic. No Wikipedia prose. |
| 07b `07b-wrecks-awois.md` | done | AWOIS page says the service is retired. 28 named NOAA ENC harbour wrecks written. Not merged into cards yet (07c). |
| 07c `07c-wrecks-cards.md` | done | `allWrecks()` concatenates curated and `awois-*` rows. Nearby same-name pairs keep both positions and say CONFLICT. |
| 08a `08a-cables-osm.md` | done | 40 OSM `submarine=yes` ways in 50.5N–53.5N, 2W–5E. Public Overpass only. Not merged into the layer yet (08c). |
| 08b `08b-cables-emodnet.md` | done | 124 thinned WFS features (telecom, power, pipeline). No Dutch telecom layer was in the WFS list. Not merged yet (08c). |
| 08c `08c-cables-layer.md` | done | One cables toggle: historic ESTIMATE routes plus OSM and EMODnet. Baked cable cards read entity properties. |
| 09a `09a-research-noaa.md` | done | `--go --source=noaa` queries Wikidata for oceanexplorer.noaa.gov items with coordinates. The query timed out on 2026-11-29; fixture was not rewritten. |
| 09b `09b-research-soi-mbari.md` | done | `--source=soi`, `--source=mbari`, and `--source=soi-mbari`. Both Wikidata queries timed out; the eastern Pacific SOI pin was left in place. |
| 09c `09c-research-onc-oet.md` | done | `--source=onc` and `--source=oet`. `siteCard` can show optional `imageryUrl`. Wikidata queries for these hosts time out the same way as 09a/09b; fixture kept. |
| 10 `10-webcams.md` | done | Added ONC SeaTube catalogue link. No scraped or embedded video. Harbour webcams left out. |
| 11a `11a-ndbc-live.md` | done | `parseNdbcRealtime` plus a buoy-card refresh. Failures say “NDBC feed unavailable”. 10 minute cache when `mayPersist` allows it. |
| 11b `11b-open-meteo.md` | done | `fetchMarine` and `sampleFromMarine`. Memory cache 30 min. Demo arrows stay ESTIMATE. Not drawn yet (11c). |
| 11c `11c-currents-particles.md` | done | Static Open-Meteo arrows around the camera (5 points, debounced). Particles were not used. Demo ESTIMATE arrows remain. |
| 12a `12a-ais-digitraffic.md` | done | When the proxy is down, `fetchOpenAis` loads Digitraffic (gzip, 150-ship cap) and refreshes every 60s. DEMO ships stay. |
| 12b `12b-ais-kystverket.md` | done | `fetchKystverket()` returns `[]`. English docs URL 404; BarentsWatch needs a registered client. No invented feed URL. `fetchOpenAis` tries it after Digitraffic. |
| 12c `12c-ais-status-models.md` | done | Extra container-line names map to the existing box model. Options copy says the key is optional and never shown. Still 6 GLBs. |
| 13 `13-tests-polish.md` | done | Tests cover the NDBC parser, Digitraffic mapper, empty Norway helper, and a live current sample. CSS contrast and card close button. |
| 99 `99-v010-final-gate.md` | done | README and SOURCES match the globe. Layer rail statuses updated so live / baked / stub are honest. NOAA CRM WMS is still a helper only. |
| fleet (extra) | done | 21 placeholder GLBs from `tools/make-fleet-glb.mjs`. No CC0 download. Heritage pins are not live AIS. AIS type 35 is `warship`. |

## Models

Downloaded: none. No CC0/CC-BY GLB was saved.

Scaffold (Blender script, already in the repo): `cargo`, `container-cosco`, `container-maersk`, `fishing`, `lpg`, `tanker`.

Placeholders (procedural, `tools/make-fleet-glb.mjs`, listed in `docs/MODELS-TODO.md`): harbour-tug, ocean-tug, pilot, ferry, laker, icebreaker, research, cruise, sailboat, titanic, america, lusitania, queen-mary, qe2, qm2, carrier, burke, ticonderoga, iowa, wasp, warship.

## Last test

`npm test` and `npm run build` passed after the fleet commit (`e17282c`). Placeholders are in `public/models/`. Nothing in `queue/v01/` remains.

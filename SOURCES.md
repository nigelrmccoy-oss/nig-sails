# Nig-Sails sources

Every claim in the sim should be traceable to a URL here or on the feature's info card. Mark **ESTIMATE** when a geometry or figure is inferred. Do not invent coordinates. **Do not use TeleGeography, Street View, or Apple Maps.**

## Bathymetry

- GEBCO compilation (public domain), WMS: https://www.gebco.net/data-products/gebco-web-services/web-map-service and https://wms.gebco.net/mapserv
- EMODnet Bathymetry WMS (CC BY 4.0): https://ows.emodnet-bathymetry.eu/wms and https://emodnet.ec.europa.eu/en/bathymetry
- NOAA NCEI bathymetry (US public domain): https://www.ncei.noaa.gov/maps/bathymetry/ and key-free WMS layer `CRM_mosaic` at https://gis.ngdc.noaa.gov/arcgis/services/DEM_mosaics/CRM_mosaic/ImageServer/WMSServer (helper only; not drawn on the globe yet)

Cache GEBCO tiles under the 16 GB LRU. Never persist Bing, Cesium ion, or Google 3D Tiles.

## Nautical

- World Port Index (NGA, US public data): https://msi.nga.mil/Publications/WPI — `msi.nga.mil` returned 503 during the bake, so `data/ports.json` is the harbor-size L subset of the same shapefile as redistributed public-domain/CC0 on https://data.humdata.org/dataset/world-port-index
- OpenSeaMap seamarks and lights (ODbL, © OpenStreetMap contributors): https://www.openseamap.org/ and tiles https://t1.openseamap.org/seamark/
- NOAA ENC / wrecks and obstructions (AWOIS): https://nauticalcharts.noaa.gov/data/wrecks-and-obstructions.html
- OSM via public Overpass (not the Ontario-only extract) for global seamarks. Local Ontario Overpass is http://127.0.0.1:12346/api/interpreter and must not be used for a global bbox.

## Shipping lanes and density

- IMF / World Bank Global Shipping Traffic Density: https://datacatalog.worldbank.org/search/dataset/0037580/Global-Shipping-Traffic-Density and https://www.imf.org/en/Topics/climate-change/ocean-and-climate
- EMODnet Human Activities vessel density (CC BY 4.0): https://ows.emodnet-humanactivities.eu/wms
- v0.1 corridor lines in `data/shipping-lanes.json` are **ESTIMATE** centerlines. The World Bank raster (`shipdensity_global.zip`, CC BY 4.0, about 535 MB) is described in `data/density-meta.json` and is not committed. The density checkbox draws EMODnet WMS layer `vesseldensity_allavg`.

## Borders and EEZ

- Natural Earth admin 0 (public domain): https://www.naturalearthdata.com/ — v0.1 uses the 110m cultural set (coastlines are coarse; that scale is an **ESTIMATE** of the shoreline) from the Natural Earth vector GeoJSON
- Marine Regions EEZ (credit VLIZ / Marine Regions): https://www.marineregions.org/ and WMS https://geo.vliz.be/geoserver/MarineRegions/wms

## Shipwrecks

- Wikidata items (CC0 facts) via SPARQL: https://query.wikidata.org/sparql — example Titanic https://www.wikidata.org/wiki/Q25173
- NOAA AWOIS / ENC wrecks (US public domain): https://nauticalcharts.noaa.gov/data/wrecks-and-obstructions.html
- EMODnet underwater cultural heritage / wrecks where open (CC BY 4.0): https://emodnet.ec.europa.eu/en/human-activities
- v0.1 `data/wrecks.json` keeps the curated fixture and adds a capped Wikidata shipwreck query (CC0). `data/wrecks-awois.json` is named harbour-scale NOAA ENC wreck points. The AWOIS service page says AWOIS is retired and points at ENC Direct. Positions marked **ESTIMATE** only when the source says the figure is approximate. A nearby same name is kept twice and marked **CONFLICT**.

## Cables (one layer; no TeleGeography)

- OSM `submarine=yes` (ODbL): public Overpass only (`overpass-api.de`, `overpass.kumi.systems`, `overpass.private.coffee`). Not `maps.mail.ru`. Not the Ontario extract. v0.1 baked a southern North Sea / Dover Strait sample.
- EMODnet telecom / power / pipelines (CC BY 4.0): https://ows.emodnet-humanactivities.eu/geonetwork/srv/api/records/39ebe289-410b-4a5d-88a4-51bfcde538de (and sibling records listed in cable-globe research)
- GEM pipelines (CC BY 4.0): https://github.com/GlobalEnergyMonitor/GOIT-GGIT-pipeline-routes
- NOAA Marine Cadastre cables (US waters): https://www.fisheries.noaa.gov/inport/item/66190
- Historic landmark cables in `data/cables.json` use documented landing areas; routes are **ESTIMATE**. Narrative background: https://atlantic-cable.com (do not copy scans or long verbatim text without asking). LoC 1858 chart (public domain): https://www.loc.gov/item/99466769

## Research and ROV sites

- NOAA Ocean Exploration / Okeanos: https://oceanexplorer.noaa.gov/
- Schmidt Ocean Institute: https://schmidtocean.org/
- MBARI: https://www.mbari.org/
- Ocean Networks Canada: https://www.oceannetworks.ca/
- Ocean Exploration Trust / Nautilus: https://nautiluslive.org/
- The research bake asks Wikidata for items whose official site is on those hosts and that already have coordinates. Those queries timed out, so `data/research-sites.json` is still the curated fixture (some pins are **ESTIMATE**).

## Live undersea webcams (link out; do not scrape)

- ONC: https://www.oceannetworks.ca/
- Nautilus Live: https://nautiluslive.org/live
- NOAA Okeanos stream page: https://oceanexplorer.noaa.gov/okeanos/media/exstream/exstream.html

## Ocean weather and currents

- NOAA NDBC buoys: https://www.ndbc.noaa.gov/ and realtime text https://www.ndbc.noaa.gov/data/realtime2/
- Open-Meteo Marine API (no key): https://marine-api.open-meteo.com/v1/marine
- OSCAR currents (NASA PO.DAAC): https://podaac.jpl.nasa.gov/dataset/OSCAR_L4_OC_FINAL_V2.0
- HYCOM: https://www.hycom.org/data/glbu0pt08
- NOAA WaveWatch III: https://polar.ncep.noaa.gov/waves/
- Copernicus Marine Service (some products need a free registration; do not commit a key): https://marine.copernicus.eu/

## Live AIS

- AISStream.io websocket (free key, via local proxy): https://aisstream.io/ and `wss://stream.aisstream.io/v0/stream`
- Finland Digitraffic AIS (open): https://www.digitraffic.fi/en/marine-traffic/ and https://meri.digitraffic.fi/api/ais/v1/locations
- Norway Kystverket AIS: https://www.kystverket.no/en/navigation-and-monitoring/ais/ — that English page returned 404, and BarentsWatch requires a registered client, so the helper returns no ships.
- Historic US AIS (not live): NOAA Marine Cadastre

The AISStream key lives outside the repo (`~/.config/nig-sails/aisstream.env` or `AISSTREAM_API_KEY`). Never commit it.

## Base map

- OpenStreetMap raster tiles (ODbL): https://tile.openstreetmap.org/  Credit: © OpenStreetMap contributors

## Ship models

Low-poly GLBs: the original six (`cargo`, `container-cosco`, `container-maersk`, `fishing`, `lpg`, `tanker`) come from `scripts/make-ships.py`. The extra hulls (tugs, pilot, ferry, laker, icebreaker, research, cruise, sailboat, heritage liners, and warship classes) are procedural placeholders from `tools/make-fleet-glb.mjs`. No third-party mesh was downloaded. Colours are flat and have no logos or wordmarks. Rebuild notes and real lengths are in `docs/MODELS-TODO.md`. Heritage items are labelled HERITAGE and are not live AIS.

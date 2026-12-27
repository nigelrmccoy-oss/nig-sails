import './ui/helmStyle.css';
import './ui/navPlotterStyle.css';
import { mountNavalGuide } from './ui/navalGuide.ts';
mountNavalGuide();
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import { bindCache, cacheKey, mayPersist } from './map/MapCache.ts';
import { ODBL_CREDIT } from './map/OverpassClient.ts';
import { bindOptions, readLocalAisKey } from './ui/options.ts';
import { bindLayerRail } from './ui/layerRail.ts';
import { bindCard, type InfoCard } from './cards.ts';
import { LAYERS, defaultEnabled, type LayerId } from './layers.ts';
import { gebcoWms, emodnetBathyWms, noaaBathyWms } from './bathymetry.ts';
import { bordersCollection, eezWms } from './borders.ts';
import { wrecksCollection } from './wrecks.ts';
import { cablesCollection } from './cables.ts';
import { portsCollection } from './ports.ts';
import { lanesCollection, vesselDensityWms } from './shipping.ts';
import { sitesCollection } from './research.ts';
import { webcamsCollection } from './webcams.ts';
import { buoysCollection, ndbcCardExtras, parseNdbcRealtime } from './weather.ts';
import { lightsCollection } from './lights.ts';
import { cardFor } from './lookup.ts';
import { demoShips, fetchOpenAis, heritageFleet, parseAisStreamMessage, pickAisMode, shipCard, type AisShip } from './ais.ts';
import { modelUrl } from './ships.ts';
import { arrowSegment, demoCurrentArrows, fetchMarine, sampleFromMarine, viewSamplePoints } from './currents.ts';
import { ENDPOINTS } from './endpoints.ts';
import { openSeaMapSeamarkLayer } from './sim/bathymetryDepth.ts';
import { mountDriveController } from './sim/driveController.ts';

const cache = bindCache('nig-sails-map');

// Cesium, not Three.js: Nigel asked for a Google Earth-style globe with many
// imagery/vector layers, 3D ship models, and picking. That matches Cesium
// (same stack as grid-globe, including the baseLayer fix). Cable-globe's
// open cable fixtures and historic ESTIMATE routes are reused as one layer.
Cesium.Ion.defaultAccessToken = '';
// OSM raster tiles stop at zoom 19; without maximumLevel Cesium requests z20+
// (HTTP 400 / CORS errors). Capping here makes Cesium overzoom the z19 tiles.
const OSM_MAX_ZOOM = 19;
const osm = new Cesium.OpenStreetMapImageryProvider({
  url: ENDPOINTS.osmTiles,
  credit: ODBL_CREDIT,
  maximumLevel: OSM_MAX_ZOOM,
});
const viewer = new Cesium.Viewer('cesiumContainer', {
  animation: false,
  timeline: false,
  geocoder: false,
  baseLayerPicker: false,
  baseLayer: new Cesium.ImageryLayer(osm),
  terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  requestRenderMode: true,
});
viewer.camera.flyTo({
  destination: Cesium.Cartesian3.fromDegrees(-30, 20, 12_000_000),
  duration: 0,
});

const enabled = defaultEnabled();
const imagery: Partial<Record<LayerId, Cesium.ImageryLayer>> = {};
const sources: Partial<Record<LayerId, Cesium.GeoJsonDataSource>> = {};
const shipEntities = new Map<string, Cesium.Entity>();

function wms(desc: { url: string; layers: string; credit: string }, noteOnError?: string): Cesium.ImageryLayer {
  const provider = new Cesium.WebMapServiceImageryProvider({
    url: desc.url,
    layers: desc.layers,
    parameters: { transparent: true, format: 'image/png', service: 'WMS', version: '1.3.0', request: 'GetMap' },
    credit: desc.credit,
    enablePickFeatures: false,
  });
  if (noteOnError) {
    let noted = false;
    provider.errorEvent.addEventListener(() => {
      if (noted) return;
      noted = true;
      const foot = document.querySelector('#foot');
      if (foot && !String(foot.textContent || '').includes(noteOnError)) {
        foot.textContent = `${noteOnError}. ${foot.textContent || ''}`;
      }
    });
  }
  return viewer.imageryLayers.addImageryProvider(provider);
}

function addGeo(id: LayerId, data: object, color: string, point = true): void {
  void Cesium.GeoJsonDataSource.load(data, {
    stroke: Cesium.Color.fromCssColorString(color),
    fill: Cesium.Color.fromCssColorString(color).withAlpha(0.35),
    strokeWidth: 2,
    clampToGround: false,
  }).then((ds) => {
    ds.name = id;
    for (const e of ds.entities.values) {
      const props = e.properties;
      const kind = props?.kind?.getValue?.() ?? id;
      const fid = String(props?.id?.getValue?.() ?? e.id);
      e.name = String(props?.name?.getValue?.() ?? fid);
      (e as Cesium.Entity & { nsKind?: string; nsId?: string }).nsKind = kind;
      (e as Cesium.Entity & { nsKind?: string; nsId?: string }).nsId = fid;
      if (point && e.position) {
        e.billboard = undefined;
        const pixelSize = id === 'ports' ? 9 : id === 'lights' ? 6 : id === 'research' || id === 'webcams' ? 8 : 7;
        const outlineColor = Cesium.Color.WHITE.withAlpha(0.8);
        const outlineWidth = 1;
        const scaleByDistance = new Cesium.NearFarScalar(2.0e5, 1.4, 1.2e7, 0.55);
        const distanceDisplayCondition = id === 'lights' ? new Cesium.DistanceDisplayCondition(0, 6.0e6) : undefined;
        e.point = new Cesium.PointGraphics({
          color: Cesium.Color.fromCssColorString(color),
          pixelSize,
          outlineColor,
          outlineWidth,
          scaleByDistance,
          distanceDisplayCondition,
        });
      }
      if (e.polyline) {
        e.polyline.clampToGround = new Cesium.ConstantProperty(true);
        e.polyline.width = new Cesium.ConstantProperty(id === 'cables' ? 2.5 : 3.5);
        e.polyline.zIndex = new Cesium.ConstantProperty(1);
      }
    }
    sources[id] = ds;
    if (enabled[id]) void viewer.dataSources.add(ds);
    viewer.scene.requestRender();
  }).catch((err) => console.warn('layer load failed', id, err));
}

const g = gebcoWms();
imagery.gebco = wms(g, 'GEBCO WMS not loaded');
imagery.gebco.show = enabled.gebco;
const e = emodnetBathyWms();
imagery['emodnet-bathy'] = wms(e);
imagery['emodnet-bathy'].show = enabled['emodnet-bathy'];
const nb = noaaBathyWms();
imagery['noaa-bathy'] = wms(nb, 'NOAA coastal DEM not loaded');
imagery['noaa-bathy'].show = enabled['noaa-bathy'];
const density = vesselDensityWms();
if (density.layers) {
  imagery.density = wms(density);
  imagery.density.show = enabled.density;
}
const ez = eezWms();
imagery.eez = wms(ez);
imagery.eez.show = enabled.eez;
const seamark = openSeaMapSeamarkLayer();
imagery.openseamap = viewer.imageryLayers.addImageryProvider(
  new Cesium.UrlTemplateImageryProvider({
    url: seamark.url,
    credit: seamark.credit,
    minimumLevel: seamark.minimumLevel,
    maximumLevel: seamark.maximumLevel,
  }),
);
imagery.openseamap.show = enabled.openseamap;
const bordersFc = bordersCollection();
if (bordersFc.features.length > 0) addGeo('borders', bordersFc, '#c5d0dc', false);

addGeo('wrecks', wrecksCollection(), '#e3b341');
addGeo('ports', portsCollection(), '#7fd4ff');
addGeo('research', sitesCollection(), '#b07dff');
addGeo('webcams', webcamsCollection(), '#ff7dce');
addGeo('buoys', buoysCollection(), '#7dffb0');
addGeo('lights', lightsCollection(), '#ffe27d');
addGeo('cables', cablesCollection(), '#5ad0e8', false);
addGeo('lanes', lanesCollection(), '#f0a060', false);

const currentDs = new Cesium.CustomDataSource('currents');
for (const a of demoCurrentArrows()) {
  currentDs.entities.add({
    name: a.source,
    position: Cesium.Cartesian3.fromDegrees(a.lon, a.lat),
    point: { pixelSize: 10, color: Cesium.Color.CYAN },
    properties: { kind: 'other', id: `current-${a.lat}-${a.lon}` },
  });
}
sources.currents = currentDs as unknown as Cesium.GeoJsonDataSource;
if (enabled.currents) void viewer.dataSources.add(currentDs);

// Static arrows (not particles): a handful of Open-Meteo samples, demo arrows if that fails.
const liveCurrents = new Cesium.CustomDataSource('currents-live');
let currentTimer = 0;
async function refreshLiveCurrents(): Promise<void> {
  if (!enabled.currents) return;
  const carto = viewer.camera.positionCartographic;
  const lat = Cesium.Math.toDegrees(carto.latitude);
  const lon = Cesium.Math.toDegrees(carto.longitude);
  liveCurrents.entities.removeAll();
  const jobs = viewSamplePoints(lat, lon).map(async (p) => {
    try {
      const marine = await fetchMarine(p.lat, p.lon);
      const sample = sampleFromMarine(p.lat, p.lon, marine);
      const seg = sample ? arrowSegment(sample) : null;
      if (!sample || !seg) return;
      liveCurrents.entities.add({
        name: sample.source,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(seg.flat()),
          width: 3,
          material: Cesium.Color.CYAN,
        },
      });
    } catch { /* demo arrows in currentDs remain */ }
  });
  await Promise.all(jobs);
  if (enabled.currents && !viewer.dataSources.contains(liveCurrents)) {
    await viewer.dataSources.add(liveCurrents);
  }
  viewer.scene.requestRender();
}
viewer.camera.moveEnd.addEventListener(() => {
  if (!enabled.currents) return;
  window.clearTimeout(currentTimer);
  currentTimer = window.setTimeout(() => { void refreshLiveCurrents(); }, 800, undefined);
});

async function placeShip(s: AisShip): Promise<void> {
  const pos = Cesium.Cartesian3.fromDegrees(s.lon, s.lat, 20);
  const heading = Cesium.Math.toRadians(s.heading ?? s.cog ?? 0);
  const hpr = new Cesium.HeadingPitchRoll(heading, 0, 0);
  const orient = Cesium.Transforms.headingPitchRollQuaternion(pos, hpr);
  let ent = shipEntities.get(s.id);
  if (!ent) {
    ent = viewer.entities.add({
      id: s.id,
      name: s.name,
      position: pos,
      orientation: orient,
      model: {
        uri: modelUrl(s.model),
        minimumPixelSize: 14,
        maximumScale: 1500,
        scale: 1,
      },
      label: {
        text: s.demo ? `${s.name}` : s.name,
        font: '12px sans-serif',
        fillColor: Cesium.Color.WHITE,
        pixelOffset: new Cesium.Cartesian2(0, -24),
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#071018cc'),
        scaleByDistance: new Cesium.NearFarScalar(1e3, 1, 2e6, 0.2),
      },
    });
    (ent as Cesium.Entity & { nsKind?: string; nsId?: string }).nsKind = 'ship';
    (ent as Cesium.Entity & { nsKind?: string; nsId?: string }).nsId = s.id;
    shipEntities.set(s.id, ent);
    (ent as Cesium.Entity & { ship?: AisShip }).ship = s;
  } else {
    ent.position = new Cesium.ConstantPositionProperty(pos);
    ent.orientation = new Cesium.ConstantProperty(orient);
    (ent as Cesium.Entity & { ship?: AisShip }).ship = s;
  }
}

let aisMode = pickAisMode({ proxyUp: false, hasKey: !!readLocalAisKey() });
const ships: AisShip[] = [];
let proxyWs: WebSocket | null = null;
function openProxyWs(): WebSocket {
  if (!proxyWs || proxyWs.readyState === WebSocket.CLOSED) {
    proxyWs = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + ENDPOINTS.aisProxyWs);
  }
  return proxyWs;
}
let aisModeConfirmed = false;
let aisRefreshArmed = false;
let renderThrottle = 0;

async function startAis(): Promise<void> {
  for (const ent of shipEntities.values()) viewer.entities.remove(ent);
  shipEntities.clear();
  ships.length = 0;
  for (const s of [...demoShips(), ...heritageFleet()]) {
    ships.push(s);
    if (enabled.ais) await placeShip(s);
  }
  let proxyUp = false;
  try {
    const r = await fetch(ENDPOINTS.aisProxyHealth, { signal: AbortSignal.timeout(1500) });
    if (r.ok) {
      const j = await r.json() as { ok?: boolean; keyConfigured?: boolean };
      proxyUp = !!(j.ok && j.keyConfigured);
    }
  } catch { /* proxy optional */ }
  aisMode = pickAisMode({ proxyUp, hasKey: !!readLocalAisKey() });
  if (proxyUp) {
    const proxyWs = openProxyWs();
    proxyWs.onopen = () => {
      proxyWs.send(JSON.stringify({
        BoundingBoxes: [[[-90, -180], [90, 180]]],
        FilterMessageTypes: ['PositionReport'],
      }));
    };
    proxyWs.onmessage = (ev) => {
      try {
        const s = parseAisStreamMessage(JSON.parse(String(ev.data)));
        if (s) {
          const idx = ships.findIndex((x) => x.id === s.id);
          if (idx >= 0) ships[idx] = s;
          else if (ships.length < 2000) ships.push(s);
          else return;
          if (enabled.ais) void placeShip(s);
          if (!renderThrottle) {
            renderThrottle = window.setTimeout(() => { renderThrottle = 0; viewer.scene.requestRender(); }, 1000);
          }
        }
      } catch { /* ignore malformed */ }
    };
    proxyWs.onerror = () => { /* fallback to open AIS */ };
    proxyWs.onclose = () => { /* fallback to open AIS */ };
  } else {
    const open = await fetchOpenAis();
    if (open.ships.length) {
      for (const s of open.ships) {
        ships.push(s);
        if (enabled.ais) await placeShip(s);
      }
      aisMode = open.mode;
    }
  }
  const kpi = document.querySelector('#kpiAis');
  if (kpi) kpi.textContent = aisModeConfirmed ? 'aisstream (proxy)' : aisMode;
  document.querySelector('#aisStatus')!.textContent = aisModeConfirmed
    ? 'AIS: local proxy reports a key is configured (not shown).'
    : aisMode === 'digitraffic'
      ? 'AIS: Finland Digitraffic (open). No AISStream key was requested.'
      : 'AIS: proxy not up — showing DEMO ships. Finland Digitraffic is the open fallback.';
  refreshKpis();
  if (!proxyUp && !aisRefreshArmed) {
    aisRefreshArmed = true;
    window.setInterval(() => { void startAis(); }, 60_000);
  }
}

const card = bindCard(document.querySelector<HTMLElement>('#card')!);

async function refreshBuoy(base: InfoCard): Promise<void> {
  const url = `${ENDPOINTS.ndbcRealtime}${base.id}.txt`;
  const fail = () => card.show({
    ...base,
    extra: { ...(base.extra || {}), Live: 'NDBC feed unavailable' },
  });
  try {
    const key = cacheKey('other', `ndbc:${base.id}`);
    let text = '';
    if (mayPersist(url)) {
      const hit = await cache.cacheGet<string>(key);
      if (hit && hit.ageMs < 10 * 60 * 1000 && typeof hit.data === 'string') text = hit.data;
    }
    if (!text) {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) { fail(); return; }
      text = await res.text();
      if (mayPersist(url)) await cache.cachePut(key, text);
    }
    const row = parseNdbcRealtime(text);
    if (!row) { fail(); return; }
    card.show({ ...base, extra: { ...(base.extra || {}), ...ndbcCardExtras(row) } });
  } catch {
    fail();
  }
}
const opt = document.querySelector<HTMLElement>('#options')!;
document.querySelector('#optBtn')!.addEventListener('click', () => {
  opt.hidden = !opt.hidden;
  if (!opt.hidden) document.querySelector<HTMLElement>('#card')!.hidden = true;
});
void bindOptions(opt, cache, () => { void startAis(); });

function setLayer(id: LayerId, on: boolean): void {
  enabled[id] = on;
  if (imagery[id]) imagery[id]!.show = on;
  const ds = sources[id];
  if (ds) {
    const has = viewer.dataSources.contains(ds);
    if (on && !has) void viewer.dataSources.add(ds);
    if (!on && has) viewer.dataSources.remove(ds, false);
  }
  if (id === 'currents') {
    const hasLive = viewer.dataSources.contains(liveCurrents);
    if (on && !hasLive) void refreshLiveCurrents();
    if (!on && hasLive) viewer.dataSources.remove(liveCurrents, false);
  }
  if (id === 'ais') {
    if (on) {
      for (const s of ships) void placeShip(s);
      if (aisModeConfirmed && proxyWs) {
        proxyWs.onmessage = (ev) => {
          try {
            const s = parseAisStreamMessage(JSON.parse(String(ev.data)));
            if (s) {
              const idx = ships.findIndex((x) => x.id === s.id);
              if (idx >= 0) ships[idx] = s;
              else if (ships.length < 2000) ships.push(s);
              else return;
              void placeShip(s);
              if (!renderThrottle) {
                renderThrottle = window.setTimeout(() => { renderThrottle = 0; viewer.scene.requestRender(); }, 1000);
              }
            }
          } catch { /* ignore malformed */ }
        };
      }
    } else {
      for (const e of shipEntities.values()) viewer.entities.remove(e);
      shipEntities.clear();
    }
  }
  refreshKpis();
  viewer.scene.requestRender();
}

bindLayerRail(document.querySelector<HTMLElement>('#layerRail')!, enabled, setLayer);


viewer.selectedEntityChanged.addEventListener((ent) => {
  if (!ent) return;
  const kind = (ent as Cesium.Entity & { nsKind?: string }).nsKind
    || ent.properties?.kind?.getValue?.();
  const id = (ent as Cesium.Entity & { nsId?: string }).nsId
    || String(ent.properties?.id?.getValue?.() ?? ent.id);
  if (kind === 'ship') {
    const s = (ent as Cesium.Entity & { ship?: AisShip }).ship || ships.find((x) => x.id === id);
    if (s) { opt.hidden = true; card.show(shipCard(s)); }
    return;
  }
  if (kind && id) {
    const c = cardFor(String(kind), String(id));
    if (c) {
      opt.hidden = true;
      card.show(c);
      if (c.kind === 'buoy') void refreshBuoy(c);
      return;
    }
    if (String(kind) === 'cable') {
      const get = (key: string) => ent.properties?.[key]?.getValue?.();
      const href = String(get('sourceUrl') || '');
      if (!href.startsWith('https://')) return;
      opt.hidden = true;
      card.show({
        id: String(id),
        kind: 'cable',
        name: String(get('name') || id),
        summary: String(get('cableType') || get('notes') || ''),
        sourceName: String(get('sourceName') || 'Open cable data'),
        sourceUrl: href,
        licence: String(get('licence') || ''),
        estimate: get('estimate') === true,
      });
    }
  }
});

function refreshKpis(): void {
  document.querySelector('#kpiShips')!.textContent = String(enabled.ais ? ships.length : 0);
  document.querySelector('#kpiWrecks')!.textContent = String(wrecksCollection().features.length);
  document.querySelector('#kpiLayers')!.textContent = String(LAYERS.filter((l) => enabled[l.id]).length);
}

document.querySelector('#foot')!.textContent =
  `${ODBL_CREDIT} · GEBCO (public domain) · EMODnet (CC BY 4.0) · open wreck, port, research and webcam sources. No TeleGeography. See SOURCES.md.`;

const drive = mountDriveController(viewer, () => ships);
void startAis();
void cache;
void drive;

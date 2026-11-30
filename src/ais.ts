/** AIS client: local proxy (AISStream), Digitraffic, Kystverket stubs, DEMO ships. */
import type { InfoCard } from './cards.ts';
import { modelForAis, type ShipModelId } from './ships.ts';
import { ENDPOINTS } from './endpoints.ts';

export type AisMode = 'aisstream' | 'digitraffic' | 'kystverket' | 'demo';

export type AisShip = {
  id: string;
  mmsi?: string;
  name: string;
  lat: number;
  lon: number;
  cog?: number;
  sog?: number;
  heading?: number;
  shipType?: number;
  model: ShipModelId;
  demo: boolean;
  /** Heritage or museum model. Never presented as live AIS. */
  heritage?: boolean;
  heritageSource?: string;
};

export const AIS_KEY_STORAGE = 'nig-sails:aisstream-key';

export function demoShips(): AisShip[] {
  const seeds: { id: string; name: string; lat: number; lon: number; type: number; cog: number }[] = [
    { id: 'demo-cosco', name: 'DEMO COSCO BOX', lat: 1.26, lon: 103.9, type: 70, cog: 310 },
    { id: 'demo-maersk', name: 'DEMO MAERSK BOX', lat: 51.95, lon: 4.05, type: 70, cog: 250 },
    { id: 'demo-lpg', name: 'DEMO LPG CARRIER', lat: 26.2, lon: 52.7, type: 84, cog: 120 },
    { id: 'demo-tanker', name: 'DEMO OIL TANKER', lat: 29.0, lon: 48.2, type: 80, cog: 140 },
    { id: 'demo-fish', name: 'DEMO FISHING VESSEL', lat: 47.6, lon: -52.7, type: 30, cog: 80 },
    { id: 'demo-cargo', name: 'DEMO CARGO SHIP', lat: 35.1, lon: 129.05, type: 70, cog: 200 },
    { id: 'demo-htug', name: 'DEMO HARBOUR TUG', lat: 51.9, lon: 4.4, type: 52, cog: 20 },
    { id: 'demo-otug', name: 'DEMO OCEAN TUG', lat: 36.9, lon: -76.2, type: 52, cog: 80 },
    { id: 'demo-pilot', name: 'DEMO PILOT BOAT', lat: 51.5, lon: 0.7, type: 50, cog: 190 },
    { id: 'demo-ferry', name: 'DEMO FERRY', lat: 53.4, lon: -3.0, type: 60, cog: 270 },
    { id: 'demo-laker', name: 'DEMO LAKER', lat: 42.3, lon: -83.0, type: 70, cog: 40 },
    { id: 'demo-ice', name: 'DEMO ICEBREAKER', lat: 60.1, lon: 24.9, type: 70, cog: 10 },
    { id: 'demo-research', name: 'DEMO RESEARCH VESSEL', lat: 36.6, lon: -122.2, type: 70, cog: 300 },
    { id: 'demo-cruise', name: 'DEMO CRUISE SHIP', lat: 25.8, lon: -80.1, type: 60, cog: 90 },
    { id: 'demo-sail', name: 'DEMO SAILBOAT', lat: 41.4, lon: -71.3, type: 36, cog: 200 },
    { id: 'demo-warship', name: 'DEMO WARSHIP', lat: 32.6, lon: -117.2, type: 35, cog: 270 },
    { id: 'demo-carrier', name: 'DEMO NIMITZ CARRIER', lat: 36.95, lon: -76.35, type: 70, cog: 180 },
    { id: 'demo-burke', name: 'DEMO BURKE DESTROYER', lat: 32.7, lon: -117.3, type: 70, cog: 90 },
    { id: 'demo-tico', name: 'DEMO TICONDEROGA', lat: 36.85, lon: -76.3, type: 70, cog: 0 },
    { id: 'demo-wasp', name: 'DEMO WASP', lat: 21.35, lon: -157.9, type: 70, cog: 45 },
  ];
  return seeds.map((s) => ({
    id: s.id,
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    cog: s.cog,
    sog: 12,
    heading: s.cog,
    shipType: s.type,
    model: modelForAis(s.type, s.name),
    demo: true,
  }));
}

/** Museum ships and wrecks. Labelled HERITAGE. Not live AIS and not in demoShips(). */
export function heritageFleet(): AisShip[] {
  const seeds: { id: string; name: string; lat: number; lon: number; modelName: string; source: string; note: string }[] = [
    { id: 'heritage-titanic', name: 'HERITAGE RMS Titanic', lat: 41.7325, lon: -49.9469, modelName: 'TITANIC', source: 'https://www.wikidata.org/wiki/Q25173', note: 'Wreck site from the curated fixture. Not live AIS.' },
    { id: 'heritage-lusitania', name: 'HERITAGE RMS Lusitania', lat: 51.419, lon: -8.547, modelName: 'LUSITANIA', source: 'https://www.wikidata.org/wiki/Q190726', note: 'Wreck off the Old Head of Kinsale, same point as the wreck fixture. Not live AIS.' },
    { id: 'heritage-queen-mary', name: 'HERITAGE Queen Mary', lat: 33.7525, lon: -118.1897, modelName: 'QUEEN MARY', source: 'https://www.queenmary.com/', note: 'Hotel ship at Long Beach. Berth pin rounded to the harbour, not a survey. ESTIMATE. Not live AIS.' },
    { id: 'heritage-america', name: 'HERITAGE SS America', lat: 28.355, lon: -14.161, modelName: 'SS AMERICA', source: 'https://en.wikipedia.org/wiki/SS_America_(1939)', note: 'American Star wreck at Playa de Garcey, Fuerteventura. Pin rounded. ESTIMATE. Not live AIS.' },
    { id: 'heritage-qe2', name: 'HERITAGE Queen Elizabeth 2', lat: 25.265, lon: 55.293, modelName: 'QE2', source: 'https://www.queenelizabeth2.com/', note: 'Hotel ship at Mina Rashid, Dubai. Berth pin rounded. ESTIMATE. Not live AIS.' },
    { id: 'heritage-qm2', name: 'HERITAGE Queen Mary 2', lat: 50.899, lon: -1.404, modelName: 'QM2', source: 'https://www.cunard.com/', note: 'Demo liner pin at Southampton, not a live AIS position. ESTIMATE. Not live AIS.' },
    { id: 'heritage-missouri', name: 'HERITAGE USS Missouri', lat: 21.3622, lon: -157.953, modelName: 'MISSOURI', source: 'https://ussmissouri.org/', note: 'Iowa-class museum ship at Pearl Harbor. Berth pin rounded. ESTIMATE. Not live AIS.' },
  ];
  return seeds.map((s) => ({
    id: s.id,
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    cog: 0,
    sog: 0,
    heading: 0,
    model: modelForAis(undefined, s.modelName),
    demo: true,
    heritage: true,
    heritageSource: s.source,
  }));
}

export function shipCard(s: AisShip): InfoCard {
  return {
    id: s.id,
    kind: 'ship',
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    summary: s.heritage
      ? 'HERITAGE model. Not live AIS.'
      : s.demo ? 'DEMO vessel (not live AIS).' : 'Live AIS position.',
    sourceName: s.heritage ? 'Heritage / museum pin' : s.demo ? 'Nig-Sails demo fleet' : 'AIS (see mode)',
    sourceUrl: s.heritageSource || (s.demo ? 'https://github.com/nigelrmccoy-oss/nig-sails' : ENDPOINTS.digitrafficDocs),
    licence: s.heritage ? 'Placeholder model; see SOURCES.md' : s.demo ? 'MIT (demo)' : 'See source operator licence',
    extra: {
      MMSI: s.mmsi || '—',
      Model: s.model,
      SOG: s.sog != null ? `${s.sog} kn` : '—',
      COG: s.cog != null ? `${s.cog}°` : '—',
    },
  };
}

export function parseAisStreamMessage(msg: unknown): AisShip | null {
  if (!msg || typeof msg !== 'object') return null;
  const m = msg as Record<string, unknown>;
  const meta = (m.MetaData || m.metadata || {}) as Record<string, unknown>;
  const body = (m.Message || m.message || m) as Record<string, unknown>;
  const pos = (body.PositionReport || body.positionReport || body) as Record<string, unknown>;
  const lat = Number(meta.latitude ?? pos.Latitude ?? pos.latitude);
  const lon = Number(meta.longitude ?? pos.Longitude ?? pos.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const name = String(meta.ShipName ?? meta.shipName ?? pos.Name ?? 'UNKNOWN').trim() || 'UNKNOWN';
  const mmsi = String(meta.MMSI ?? meta.mmsi ?? pos.UserID ?? '');
  const shipType = Number(meta.shipType ?? pos.ShipType ?? pos.Type) || undefined;
  const cog = Number(pos.Cog ?? pos.COG ?? pos.cog);
  const heading = Number(pos.TrueHeading ?? pos.Heading ?? pos.heading);
  const sog = Number(pos.Sog ?? pos.SOG ?? pos.sog);
  const id = mmsi || `${lon.toFixed(3)},${lat.toFixed(3)}`;
  return {
    id,
    mmsi: mmsi || undefined,
    name,
    lat,
    lon,
    cog: Number.isFinite(cog) ? cog : undefined,
    sog: Number.isFinite(sog) ? sog : undefined,
    heading: Number.isFinite(heading) && heading < 360 ? heading : (Number.isFinite(cog) ? cog : undefined),
    shipType,
    model: modelForAis(shipType, name),
    demo: false,
  };
}

export function pickAisMode(opts: { proxyUp: boolean; hasKey: boolean }): AisMode {
  if (opts.proxyUp || opts.hasKey) return 'aisstream';
  return 'demo';
}

export const DIGITRAFFIC_URL = ENDPOINTS.digitrafficAis;
export const DIGITRAFFIC_VESSELS_URL = 'https://meri.digitraffic.fi/api/ais/v1/vessels';
export const KYSTVERKET_DOCS = ENDPOINTS.kystverketDocs;

const DIGITRAFFIC_HEADERS = {
  'User-Agent': 'nig-sails/0.1 (nigelrmccoy-oss)',
  Accept: 'application/json',
  'Accept-Encoding': 'gzip',
};

/** Pure mapper for the Digitraffic locations GeoJSON plus the optional vessels list. */
export function parseDigitrafficLocations(locations: unknown, vessels?: unknown, limit = 150): AisShip[] {
  const meta = new Map<string, { name?: string; shipType?: number }>();
  if (Array.isArray(vessels)) {
    for (const raw of vessels) {
      if (!raw || typeof raw !== 'object') continue;
      const v = raw as Record<string, unknown>;
      const mmsi = String(v.mmsi ?? '');
      if (!mmsi) continue;
      const shipType = Number(v.shipType);
      meta.set(mmsi, {
        name: typeof v.name === 'string' ? v.name.trim() : undefined,
        shipType: Number.isFinite(shipType) ? shipType : undefined,
      });
    }
  }
  const features = (locations && typeof locations === 'object'
    ? (locations as { features?: unknown[] }).features
    : undefined) || [];
  const out: AisShip[] = [];
  for (const raw of features) {
    if (out.length >= limit) break;
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as Record<string, unknown>;
    const geom = f.geometry as { coordinates?: unknown[] } | undefined;
    const coords = geom?.coordinates;
    const lon = Number(coords?.[0]);
    const lat = Number(coords?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const props = (f.properties || {}) as Record<string, unknown>;
    const mmsi = String(f.mmsi ?? props.mmsi ?? '');
    const extra = mmsi ? meta.get(mmsi) : undefined;
    const name = extra?.name || (mmsi ? `MMSI ${mmsi}` : 'AIS vessel');
    const sog = Number(props.sog);
    const cog = Number(props.cog);
    const heading = Number(props.heading);
    const shipType = extra?.shipType;
    out.push({
      id: mmsi ? `fi-${mmsi}` : `${lon.toFixed(3)},${lat.toFixed(3)}`,
      mmsi: mmsi || undefined,
      name,
      lat,
      lon,
      cog: Number.isFinite(cog) ? cog : undefined,
      sog: Number.isFinite(sog) ? sog : undefined,
      heading: Number.isFinite(heading) && heading < 360 ? heading : undefined,
      shipType,
      model: modelForAis(shipType, name),
      demo: false,
    });
  }
  return out;
}

export async function fetchDigitraffic(): Promise<AisShip[]> {
  const loc = await fetch(DIGITRAFFIC_URL, { headers: DIGITRAFFIC_HEADERS, signal: AbortSignal.timeout(12_000) });
  if (!loc.ok) throw new Error(`digitraffic ${loc.status}`);
  const locations = await loc.json();
  let vessels: unknown = [];
  try {
    const vr = await fetch(DIGITRAFFIC_VESSELS_URL, { headers: DIGITRAFFIC_HEADERS, signal: AbortSignal.timeout(12_000) });
    if (vr.ok) vessels = await vr.json();
  } catch { /* names are optional */ }
  return parseDigitrafficLocations(locations, vessels);
}

/**
 * Norway coastal AIS. No key-free URL was confirmed (see ENDPOINTS.kystverketAis).
 * Returns an empty list rather than inventing an endpoint or scraping a map.
 */
export async function fetchKystverket(): Promise<AisShip[]> {
  if (!ENDPOINTS.kystverketAis) return [];
  return [];
}

/** Open AIS used when the local AISStream proxy is down. Digitraffic, then Norway, then demo. */
export async function fetchOpenAis(): Promise<{ mode: 'digitraffic' | 'kystverket' | 'demo'; ships: AisShip[] }> {
  try {
    const ships = await fetchDigitraffic();
    if (ships.length) return { mode: 'digitraffic', ships };
  } catch { /* try Norway next */ }
  try {
    const ships = await fetchKystverket();
    if (ships.length) return { mode: 'kystverket', ships };
  } catch { /* demo ships already on the globe */ }
  return { mode: 'demo', ships: [] };
}
export const AISSTREAM_WS = ENDPOINTS.aisstreamWs;
export const AIS_PROXY_WS = ENDPOINTS.aisProxyWs;
